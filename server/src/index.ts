import express from 'express';
import { createServer } from 'http';
import { Server } from 'socket.io';
import cors from 'cors';
import { createClient } from 'redis';
import { createAdapter } from '@socket.io/redis-adapter';
import { ClientToServerEvents, ServerToClientEvents, ProjectData, Task } from './types';

const app = express();
app.use(cors());

const httpServer = createServer(app);

const projects: Record<string, ProjectData> = {};

const pubClient = createClient({ url: 'redis://localhost:6379' });
const subClient = pubClient.duplicate(); 

const PORT = process.env.PORT || 3001;

async function startServer() {
    let io: Server<ClientToServerEvents, ServerToClientEvents>;

    try {
        await Promise.all([pubClient.connect(), subClient.connect()]);
        console.log('Connected to Redis');
        
        io = new Server(httpServer, {
            cors: { origin: "*", methods: ["GET", "POST"] },
            adapter: createAdapter(pubClient, subClient)
        });
    } catch (e) {
        console.log('Redis not found, running in memory mode.');
        io = new Server(httpServer, {
            cors: { origin: "*", methods: ["GET", "POST"] }
        });
    }

    io.on('connection', (socket) => {
        console.log(`Client connected: ${socket.id}`);

        socket.on('JOIN_PROJECT', ({ projectId, username }) => {
            socket.join(projectId);
            
            if (!projects[projectId]) {
                projects[projectId] = { 
                    tasks: generateInitialTasks(), 
                    users: {} 
                };
            }

            projects[projectId].users[socket.id] = username;

            socket.emit('INIT_STATE', {
                tasks: projects[projectId].tasks,
                users: Object.values(projects[projectId].users)
            });

            socket.to(projectId).emit('USER_JOINED', Object.values(projects[projectId].users));
        });

        socket.on('START_EDITING', async ({ projectId, taskId, userId }) => {
            const project = projects[projectId];
            if(!project) return;
            
            let isLocked = false;
            
            if (pubClient.isOpen) {
                const lockKey = `lock:${taskId}`;
                // NX - set if not exists, EX: 10 - expire key after 10 seconds
                const result = await pubClient.set(lockKey, userId, { NX: true, EX: 10 });
                isLocked = !result; // result is null if key existed (locked)
            } else {
                 const task = project.tasks[taskId];
                 if (task.lockedBy && task.lockedBy !== userId) isLocked = true;
                 else { 
                     task.lockedBy = userId; 
                     setTimeout(() => { if(task.lockedBy === userId) task.lockedBy = null; }, 10_000); 
                 }
            }

            if (isLocked) {
                socket.emit('ERROR', { message: 'Task is locked by another user' });
            } else {
                io.to(projectId).emit('TASK_LOCKED', { taskId, userId });
            }
        });

        socket.on('UPDATE_TASK', ({ projectId, task }) => {
            const project = projects[projectId];
            if (!project) return;

            const currentTask = project.tasks[task.id];

            // Conflict resolution - Version Check
            if (currentTask && task.version <= currentTask.version) {
                console.log(`Conflict: Server v${currentTask.version} vs Client v${task.version}`);
                socket.emit('TASK_UPDATED', currentTask);
                return;
            }

            project.tasks[task.id] = task;

            socket.broadcast.to(projectId).emit('TASK_UPDATED', task);
        });

        socket.on('disconnect', () => {
            for (const projectId in projects) {
                if (projects[projectId].users[socket.id]) {
                    delete projects[projectId].users[socket.id];
                    io.to(projectId).emit('USER_JOINED', Object.values(projects[projectId].users));
                }
            }
        });
    });

    httpServer.listen(PORT, () => {
        console.log(`Server running on port ${PORT}`);
    });
}

function generateInitialTasks(): Record<string, Task> {
    return {
        '1': { id: '1', title: 'Excavation', status: 'TODO', version: 1, lockedBy: null },
        '2': { id: '2', title: 'Pour Foundation', status: 'TODO', version: 1, lockedBy: null },
        '3': { id: '3', title: 'Steel Framework', status: 'DOING', version: 1, lockedBy: null },
    };
}

startServer();