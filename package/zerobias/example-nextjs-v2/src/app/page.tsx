"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

/** The app root opens the first page, Home, as the other apps' roots open theirs. */
const START = "/home";

export default function Root() {
  const router = useRouter();
  useEffect(() => {
    router.replace(START);
  }, [router]);
  return null;
}
