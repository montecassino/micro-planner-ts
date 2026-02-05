export type TaskStatus = 'TODO' | 'DOING' | 'DONE';

export interface Task {
    id: string;
    title: string;
    status: TaskStatus;
    version: number;
    lockedBy: string | null; 
}

export interface ProjectData {
    tasks: Record<string, Task>;
    users: Record<string, string>; // socketId -> username
}

// Events the Client sends to Server
export interface ClientToServerEvents {
    JOIN_PROJECT: (data: { projectId: string; username: string }) => void;
    UPDATE_TASK: (data: { projectId: string; task: Task }) => void;
    START_EDITING: (data: { projectId: string; taskId: string; userId: string }) => void;
}

// Events the Server sends to Client
export interface ServerToClientEvents {
    INIT_STATE: (data: { tasks: Record<string, Task>; users: string[] }) => void;
    USER_JOINED: (users: string[]) => void;
    TASK_UPDATED: (task: Task) => void;
    TASK_LOCKED: (data: { taskId: string; userId: string }) => void;
    ERROR: (data: { message: string }) => void;
}