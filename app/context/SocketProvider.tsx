// context/SocketProvider.tsx
"use client";
import {
  createContext,
  useContext,
  useRef,
  useEffect,
  useState,
  ReactNode,
} from "react";
import { io, Socket } from "socket.io-client";
import { Preferences } from "@capacitor/preferences";
import { selectableVilles, useUser } from "./UserContext";

export const SocketContext = createContext<{
  socket: Socket | null;
  ready: boolean;
}>({ socket: null, ready: false });

export default function SocketProvider({ children }: { children: ReactNode }) {
  const socketRef = useRef<Socket | null>(null);
  const [ready, setReady] = useState(false);
  const { user } = useUser();
  // غرف socket لكل مناطق الأدمين: إشعارات الطلبيات تصل من كل مناطقه مهما كانت المنطقة المختارة
  const rooms = selectableVilles(user)
    .map((v) => `admin_${v.toLowerCase()}`)
    .sort()
    .join("|");
  const userId = user?.id;

  useEffect(() => {
    if (!userId || !rooms) return;
    // المصادقة (bulek_backend service/socket_auth.ts): توكن الأدمين في handshake (يُقرأ عند كل اتصال)
    const socket = io("https://api.bulekeats.com", {
      transports: ["websocket"],
      withCredentials: true,
      auth: (cb) => {
        Preferences.get({ key: "token" })
          .then(({ value }) => cb({ token: value ?? "", app: "dashboard" }))
          .catch(() => cb({ token: "", app: "dashboard" }));
      },
    });
    socketRef.current = socket;

    socket.on("connect", () => {
      socket.emit("connectedUser", { userId });
      for (const room of rooms.split("|")) socket.emit("joinAdmin", { role: room });
      setReady(true);
    });

    socket.on("disconnect", () => {
      setReady(false);
    });

    // اتصال واحد: يُعاد فقط عند تغيّر الحساب أو مناطقه (لا عند كل تحديث كل دقيقتين)
    return () => {
      socket.off();
      socket.disconnect();
      if (socketRef.current === socket) socketRef.current = null;
      setReady(false);
    };
  }, [userId, rooms]);

  return (
    <SocketContext.Provider value={{ socket: socketRef.current, ready }}>
      {children}
    </SocketContext.Provider>
  );
}

export const useSocket = () => useContext(SocketContext);
