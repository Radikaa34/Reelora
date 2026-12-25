
import { NextResponse } from "next/server";

const BASE_URL = "https://api.themoviedb.org/3";
const IMAGE_BASE = "https://image.tmdb.org/t/p";

type TMDBCastMember = {
  id: number;
  name: string;
  character?: string;
  profile_path?: string | null;
  order?: number;
};

type TMDBCreditsResponse = {
  cast?: TMDBCastMember[];
};

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const apiKey = process.env.TMDB_API_KEY;

  if (!apiKey) {
    return NextResponse.json(
      { error: "TMDB_API_KEY is missing." },
      { status: 500 }
    );
  }

  try {
    const { id } = await params;
    const dramaId = Number(id);

    if (!Number.isInteger(dramaId) || dramaId <= 0) {
      return NextResponse.json(
        { error: "Invalid drama ID." },
        { status: 400 }
      );
    }

    const url = new URL(`${BASE_URL}/tv/${dramaId}/credits`);
    url.searchParams.set("api_key", apiKey);
    url.searchParams.set("language", "en-US");

    const response = await fetch(url.toString(), {
      next: { revalidate: 3600 },
    });

    if (!response.ok) {
      throw new Error(`TMDB credits request failed: ${response.status}`);
    }

    const data: TMDBCreditsResponse = await response.json();

    const cast = (data.cast || [])
      .sort((a, b) => (a.order ?? 999) - (b.order ?? 999))
      .slice(0, 20)
      .map((person) => ({
        id: person.id,
        name: person.name,
        character: person.character || "Unknown role",
        profile: person.profile_path
          ? `${IMAGE_BASE}/w185${person.profile_path}`
          : null,
        order: person.order ?? 999,
      }));

    return NextResponse.json(
      { cast },
      {
        headers: {
          "Cache-Control":
            "public, s-maxage=3600, stale-while-revalidate=7200",
        },
      }
    );
  } catch (error) {
    console.error("Drama cast API error:", error);

    return NextResponse.json(
      { error: "Unable to fetch drama cast." },
      { status: 500 }
    );
  }
}
