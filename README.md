# Micro Planner TS

My motivation behind building this is to refresh my knowledge about using socket io, build a project around it, and to learn how to build a real time collaboration tool. This planner is like a Trello board where you can move tasks around and can support multiple users. There's a locking involved where a task can be locked for 10 seconds so that it prevents other users from modifying the status of the task for a certain project. Backend also supports horizontal scaling of the websocket servers powered by Redis

**Quick Start:**

1.  npm install for both client and server
2.  docker run --name redis-ts -p 6379:6379 -d redis
3.  client: npm run dev
4.  server: npx ts-node src/index.ts  
     

**Future Ideas:**

1.  Possibly remove locking and enable last write win