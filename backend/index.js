import './config/env.js';
import http from 'http';
import { createApp } from './app.js';
import { createSocketServer } from './socket.js';
import { notifyOverdueFollowUps } from './services/followUpService.js';
import { logError, logInfo } from './utils/logger.js';
import { connectDB } from './utils/db.js';
import { appConfig } from './config/appConfig.js';

const app = createApp();
const server = http.createServer(app);
const io = createSocketServer(server);
app.set('io', io);

async function startServer() {
  await connectDB();
  // Render may sleep between checks. The queue always reads current records.
  const checkFollowUps = () => notifyOverdueFollowUps(io).catch((error) => {
    logError('Overdue follow-up check failed', { message: error.message });
  });
  void checkFollowUps();
  setInterval(checkFollowUps, 60 * 60 * 1000).unref();
  server.listen(appConfig.port, () => {
    logInfo('SDAS API running', { url: `http://localhost:${appConfig.port}` });
  });
}

startServer().catch((error) => {
  console.error('Failed to start server', error);
  process.exit(1);
});
