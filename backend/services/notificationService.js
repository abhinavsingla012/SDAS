import { Notification } from '../models/Notification.js';
import { AppError } from '../middleware/errorMiddleware.js';

const MAX_NOTIFICATIONS = 50;

export async function listNotifications(user) {
  const [items, unreadCount] = await Promise.all([
    Notification.find({ recipient: user._id }).sort({ createdAt: -1 }).limit(MAX_NOTIFICATIONS),
    Notification.countDocuments({ recipient: user._id, isRead: false }),
  ]);
  return { items, unreadCount };
}

export async function markNotificationRead(user, id) {
  const notification = await Notification.findOneAndUpdate(
    { _id: id, recipient: user._id },
    { isRead: true },
    { new: true }
  );
  if (!notification) {
    throw new AppError('Notification not found', 404);
  }
  return notification;
}

export async function markAllNotificationsRead(user) {
  await Notification.updateMany({ recipient: user._id, isRead: false }, { isRead: true });
}
