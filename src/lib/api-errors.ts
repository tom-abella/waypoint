import { NextResponse } from "next/server";
import { PlaceSearchError } from "@/lib/osm-places";

export function placesErrorResponse(error: unknown): NextResponse {
  if (error instanceof PlaceSearchError) {
    return NextResponse.json({ error: error.message }, { status: 502 });
  }
  console.error("Unexpected places error", error);
  return NextResponse.json({ error: "Couldn't finish that search. Try again." }, { status: 500 });
}
