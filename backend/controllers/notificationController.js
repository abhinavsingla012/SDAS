import { listNotifications, markAllNotificationsRead, markNotificationRead } from '../services/notificationService.js';

export async function getNotifications(req, res, next) {
  try {
    const { items, unreadCount } = await listNotifications(req.user);
    res.status(200).json({ status: 'success', unreadCount, data: items });
  } catch (error) {
    next(error);
  }
}

export async function readNotification(req, res, next) {
  try {
    const notification = await markNotificationRead(req.user, req.params.id);
    res.status(200).json({ status: 'success', data: notification });
  } catch (error) {
    next(error);
  }
}

export async function readAllNotifications(req, res, next) {
  try {
    await markAllNotificationsRead(req.user);
    res.status(200).json({ status: 'success', message: 'All notifications marked as read' });
  } catch (error) {
    next(error);
  }
}
