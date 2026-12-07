"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { HomeEmpty } from "@/components/HomeEmpty";
// The starter pages: remove this line (and set START to null) when you remove src/boilerplate/.
import { BOILERPLATE_HOME } from "@/boilerplate/boilerplate";

/** Where the app opens. With the starter pages, the read-me; without them, the empty home page with the next steps. */
const START: string | null = BOILERPLATE_HOME;

export default function Home() {
  const router = useRouter();
  useEffect(() => {
    if (START) router.replace(START);
  }, [router]);
  return START ? null : <HomeEmpty />;
}
