"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { HomeEmpty } from "@/components/HomeEmpty";
// The starter pages: remove this line (and set START to null) when you remove src/boilerplate/.
import { BOILERPLATE_HOME } from "@/boilerplate/boilerplate";

/**
 * Where the app opens: your first page (`node scripts/add-page.mjs` sets it when it adds that page); before then, the
 * read-me with the starter pages, or the empty home page with the next steps without them.
 */
const START: string | null = BOILERPLATE_HOME;

export default function Home() {
  const router = useRouter();
  useEffect(() => {
    if (START) router.replace(START);
  }, [router]);
  return START ? null : <HomeEmpty />;
}
