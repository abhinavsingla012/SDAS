import { followUpKeys } from '../api/followUps.js';
import { useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { io } from 'socket.io-client';
import { getAccessToken, renewSession } from '../api/client.js';
import { interventionKeys } from '../api/interventions.js';
import { notificationKeys } from '../api/notifications.js';
import { studentKeys } from '../api/students.js';
import { userKeys } from '../api/users.js';
import { toast } from '../design/toast.js';

const SOCKET_URL = import.meta.env.VITE_SOCKET_URL || undefined;
const TONES = { RISK_ALERT: 'warning' };

export function useRealtime(userId) {
  const queryClient = useQueryClient();

  useEffect(() => {
    const socket = io(SOCKET_URL, { auth: (send) => send({ token: getAccessToken() }) });
    const invalidate = (...keys) => keys.forEach((queryKey) => queryClient.invalidateQueries({ queryKey }));
    let renewed = false;

    socket.on('connect', () => {
      renewed = false;
      invalidate(notificationKeys.all, followUpKeys.all);
    });

    socket.on('connect_error', () => {
      if (socket.active || renewed) return;
      renewed = true;
      renewSession().then(
        () => socket.connect(),
        () => {}
      );
    });

    socket.on('notification_received', (note) => {
      invalidate(notificationKeys.all);
      if (note.data?.studentId) invalidate(studentKeys.all, followUpKeys.all);
      if (note.type === 'FOLLOW_UP') invalidate(followUpKeys.all);
      toast({ title: note.title, message: note.message, tone: TONES[note.type] });
    });
    socket.on('intervention_logged', () => invalidate(interventionKeys.all, studentKeys.all, followUpKeys.all));
    socket.on('student_assigned', () => invalidate(studentKeys.all, userKeys.all, followUpKeys.all));
    socket.on('student_unassigned', () => invalidate(studentKeys.all, userKeys.all, followUpKeys.all));

    return () => socket.disconnect();
  }, [queryClient, userId]);
}
