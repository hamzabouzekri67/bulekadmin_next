/* eslint-disable react-hooks/exhaustive-deps */
"use client";

import { Dispatch, SetStateAction, useEffect, useRef, useState } from "react";
import { useUser, User, getCurrentVille } from "../../../context/UserContext";
import { Order } from "../../../types/Orders";
import { useOrders } from "../../../context/UserOrdersContext";
import { useSocket } from "../../../hooks/useSocket";
import { useRouter } from "next/navigation";
import { Preferences } from "@capacitor/preferences";

const API_URL = process.env.NEXT_PUBLIC_API_URL;
const FETCH_ORDER = process.env.NEXT_PUBLIC_FETCH_ORDER;

export function useOrderDetails() {
  const url = `${API_URL}${FETCH_ORDER}`;
  const router = useRouter();
  const { user } = useUser();
  const {
    newOrders,
    setNewOrders,
    myOrders,
    setmyOrders,
    orderEnCours,
    setOrderEnCours,
    orderEnRoute,
    setOrderEnRoute,
    newAutoOrders,
    setnewAutoOrders,
    setpendingMenuUpdates,
    pendingMenuUpdates,
  } = useOrders();
  const { socket, ready } = useSocket();
  const didFetch = useRef(false);

  const [stats, setStats] = useState({
    usersCount: 0,
    driversCount: 0,
    restaurantsCount: 0,
    totalProductsPending: 0,
  });

  const loadData = async () => {
    if (!user) return;
    await fetchOrders(
      url,
      user,
      setNewOrders,
      setmyOrders,
      setOrderEnCours,
      setOrderEnRoute,
      setnewAutoOrders,
      router,
      setStats,
    );
  };

  useEffect(() => {
    if (!user) return;

    if (ready && socket) {
      socket?.off("receive_order");
      socket?.on("receive_order", (e) => {
        console.log("e", e);

        const order: Order = e;

        setNewOrders((prevOrders: Order[]) => {
          if (!prevOrders.find((o) => o.id === order._id)) {
            return [order, ...prevOrders];
          }
          return prevOrders;
        });
      });
      //  socket?.off("sendOrderToRestaurant")
      //  socket?.on("sendOrderToRestaurant" ,(e) =>{
      //       const order: Order = e

      //        setNewOrders((prevOrders: Order[]) => {
      //         if (!prevOrders.find(o => o.id === order.id)) {
      //           return [order, ...prevOrders];
      //         }
      //         return prevOrders;
      //       });
      //   })

      socket?.off("driverconfirmation");
      socket?.on("driverconfirmation", (e) => {
        const orderId: string = e.orderId;

        setOrderEnCours((prevEnCours) => {
          const orderToMove = prevEnCours.find((o) => o.id === orderId);
          if (!orderToMove) return prevEnCours;

          const updatedEnCours = prevEnCours.filter((o) => o.id !== orderId);

          setOrderEnRoute((prevEnRoute) => {
            if (prevEnRoute.find((o) => o.id === orderId)) return prevEnRoute;
            return [orderToMove, ...prevEnRoute];
          });

          return updatedEnCours;
        });
      });

      //completed
      socket?.off("completed");
      socket?.on("completed", (e) => {
        setOrderEnRoute((prevEnRoute) => {
          return prevEnRoute.filter((o) => o.id !== e.orderId);
        });
      });
    }

    //  if (didFetch.current) return;
    //  didFetch.current = true;
    if (!didFetch.current) {
      didFetch.current = true;
      loadData();
    }
  }, [ready, setNewOrders, socket, url, user]);
  return {
    newOrders,
    myOrders,
    orderEnCours,
    orderEnRoute,
    newAutoOrders,
    stats,
    refetch: loadData,
    pendingMenuUpdates,
  };
}

const fetchOrders = async (
  url: string,
  user: User,
  setNewOrders: (val: Order[]) => void,
  setmyOrders: (val: Order[]) => void,
  setOrderEnCours: (val: Order[]) => void,
  setOrderEnRoute: (val: Order[]) => void,
  setnewAutoOrders: (val: Order[]) => void,
  router: ReturnType<typeof useRouter>,
  setStats: Dispatch<
    SetStateAction<{
      usersCount: number;
      driversCount: number;
      restaurantsCount: number;
      totalProductsPending: number;
    }>
  >,
  // setStats: (val: unknown) => void,
) => {
  const orders = await GET(url, user);

  console.log("orders",orders);

  if (orders.message === "Invalid Token") {
    localStorage.removeItem("token");
    // router.replace("/login");
    return;
  }

  if (!orders || !orders.result.orders) return null;

  const pending = orders.result.orders.filter((o: Order) => {
    return (
      o.status === "pending" && (o.claimId === null || o.claimId === undefined)
    );
  });

  const myOrder = orders.result.orders.filter((o: Order) => {
    return o.status === "pending" && o.claimId === user.id;
  });

  const enCours = orders.result.orders.filter(
    (o: Order) => o.status === "prepare" || o.status === "ready",
  );
  const enRoute = orders.result.orders.filter(
    (o: Order) => o.status === "delivery",
  );

  setNewOrders(pending);
  setmyOrders(myOrder);
  setOrderEnCours(enCours);
  setOrderEnRoute(enRoute);
  setnewAutoOrders(pending);
  setStats({
    usersCount: orders.result.stats.usersCount || 0,
    driversCount: orders.result.stats.driversCount || 0,
    restaurantsCount: orders.result.stats.restaurantsCount || 0,
    totalProductsPending: orders.result.stats.totalProductsPending || 0, 
  });
}; 

export async function GET(url: string, user: User) {
  try {
    const { value: token } = await Preferences.get({ key: "token" });
    const res = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      // credentials: "include",

      // id/role يأخذهما الخادم من التوكن؛ المنطقة = المختارة في المحوّل
      body: JSON.stringify({ ville: getCurrentVille(), id: user?.id }),
    });
    if (res.ok) {
      return await res.json();
    }
    return null;

    // eslint-disable-next-line @typescript-eslint/no-unused-vars
  } catch (error: unknown) {
    //console.log(error);
    return null;
  }
}
