"use client";

import { useEffect } from "react";
import { markRequestsSeen } from "@/app/actions";

export function MarkRequestsSeen() {
  useEffect(() => {
    void markRequestsSeen();
  }, []);
  return null;
}
