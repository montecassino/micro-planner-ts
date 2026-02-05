import React, { useEffect, useState, useRef, useCallback } from "react";
import { io, Socket } from "socket.io-client";
import { debounce } from "lodash";

type TaskStatus = "TODO" | "DOING" | "DONE";

interface Task {
  id: string;
  title: string;
  status: TaskStatus;
  version: number;
  lockedBy: string | null;
}

interface ServerToClientEvents {
  INIT_STATE: (data: { tasks: Record<string, Task>; users: string[] }) => void;
  USER_JOINED: (users: string[]) => void;
  TASK_UPDATED: (task: Task) => void;
  TASK_LOCKED: (data: { taskId: string; userId: string }) => void;
  ERROR: (data: { message: string }) => void;
}

interface ClientToServerEvents {
  JOIN_PROJECT: (data: { projectId: string; username: string }) => void;
  UPDATE_TASK: (data: { projectId: string; task: Task }) => void;
  START_EDITING: (data: {
    projectId: string;
    taskId: string;
    userId: string;
  }) => void;
}

const styles = {
  board: {
    display: "flex",
    gap: "20px",
    padding: "20px",
    background: "#f0f2f5",
    minHeight: "100vh",
  },
  column: {
    flex: 1,
    background: "#e1e4e8",
    padding: "10px",
    borderRadius: "8px",
    minHeight: "400px",
  },
  card: {
    background: "white",
    padding: "15px",
    marginBottom: "10px",
    borderRadius: "4px",
    boxShadow: "0 1px 3px rgba(0,0,0,0.12)",
    cursor: "grab",
    userSelect: "none" as const,
  },
  header: {
    marginBottom: "20px",
    padding: "20px",
    background: "#333",
    color: "white",
    display: "flex",
    justifyContent: "space-between",
  },
  locked: { border: "2px solid red", opacity: 0.7 },
  userBadge: {
    background: "#28a745",
    padding: "2px 8px",
    borderRadius: "12px",
    fontSize: "12px",
    marginLeft: "5px",
  },
};

const PROJECT_ID = "demo-room";
const USER_ID = `User-${Math.floor(Math.random() * 1000)}`;

const socket: Socket<ServerToClientEvents, ClientToServerEvents> = io(
  "http://localhost:3001",
);

export default function MicroPlanner() {
  const [tasks, setTasks] = useState<Record<string, Task>>({});
  const [activeUsers, setActiveUsers] = useState<string[]>([]);
  const [lockedTasks, setLockedTasks] = useState<Record<string, string>>({}); // taskId -> userId

  const tasksRef = useRef(tasks);
  tasksRef.current = tasks;

  useEffect(() => {
    socket.emit("JOIN_PROJECT", { projectId: PROJECT_ID, username: USER_ID });

    socket.on("INIT_STATE", (data) => {
      setTasks(data.tasks);
      setActiveUsers(data.users);
    });

    socket.on("USER_JOINED", (users) => setActiveUsers(users));

    socket.on("TASK_UPDATED", (updatedTask) => {
      setTasks((prev) => ({ ...prev, [updatedTask.id]: updatedTask }));
    });

    socket.on("TASK_LOCKED", ({ taskId, userId }) => {
      setLockedTasks((prev) => ({ ...prev, [taskId]: userId }));
      setTimeout(() => {
        setLockedTasks((prev) => {
          const next = { ...prev };
          delete next[taskId];
          return next;
        });
      }, 10000);
    });

    socket.on("ERROR", (err) => alert(err.message));

    return () => {
      socket.off();
    };
  }, []);

  // Debounced Network Request
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const debouncedEmit = useCallback(
    debounce((newTask: Task) => {
      socket.emit("UPDATE_TASK", { projectId: PROJECT_ID, task: newTask });
    }, 100),
    [],
  );

  const handleMoveTask = (taskId: string, newStatus: TaskStatus) => {
    const currentTask = tasks[taskId];
    if (!currentTask) return;

    if (lockedTasks[taskId] && lockedTasks[taskId] !== USER_ID) {
      alert("Task is locked!");
      return;
    }

    const updatedTask: Task = {
      ...currentTask,
      status: newStatus,
      version: currentTask.version + 1,
    };

    setTasks((prev) => ({ ...prev, [taskId]: updatedTask }));
    debouncedEmit(updatedTask);
  };

  const handleDragStart = (e: React.DragEvent, taskId: string) => {
    e.dataTransfer.setData("taskId", taskId);
    socket.emit("START_EDITING", {
      projectId: PROJECT_ID,
      taskId,
      userId: USER_ID,
    });
  };

  return (
    <div>
      <div style={styles.header}>
        <h3>Task Planner</h3>
        <div>
          Me: <strong>{USER_ID}</strong> | Active:{" "}
          {activeUsers.map((u) => (
            <span key={u} style={styles.userBadge}>
              {u}
            </span>
          ))}
        </div>
      </div>

      <div style={styles.board}>
        {(["TODO", "DOING", "DONE"] as TaskStatus[]).map((status) => (
          <div
            key={status}
            style={styles.column}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              const taskId = e.dataTransfer.getData("taskId");
              handleMoveTask(taskId, status);
            }}
          >
            <h4>{status}</h4>
            {Object.values(tasks)
              .filter((t) => t.status === status)
              .map((task) => (
                <div
                  key={task.id}
                  style={{
                    ...styles.card,
                    ...(lockedTasks[task.id] ? styles.locked : {}),
                  }}
                  draggable
                  onDragStart={(e) => handleDragStart(e, task.id)}
                >
                  <strong>{task.title}</strong>
                  <div style={{ fontSize: "10px", color: "#666" }}>
                    v{task.version}
                    {lockedTasks[task.id]
                      ? ` (Locked: ${lockedTasks[task.id]})`
                      : ""}
                  </div>
                </div>
              ))}
          </div>
        ))}
      </div>
    </div>
  );
}
