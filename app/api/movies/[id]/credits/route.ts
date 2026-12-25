import { NextRequest, NextResponse } from "next/server";

const BASE_URL = "https://api.themoviedb.org/3";
const IMAGE_BASE = "https://image.tmdb.org/t/p";

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const apiKey = process.env.TMDB_API_KEY;

  if (!apiKey) {
    return NextResponse.json(
      { error: "TMDB API key is missing." },
      { status: 500 }
    );
  }

  try {
    const { id } = await params;

    if (!/^\d+$/.test(id)) {
      return NextResponse.json(
        { error: "Invalid movie ID." },
        { status: 400 }
      );
    }

    const response = await fetch(
      `${BASE_URL}/movie/${id}/credits?api_key=${apiKey}&language=en-US`,
      { next: { revalidate: 86400 } }
    );

    if (!response.ok) {
      return NextResponse.json(
        { error: "Unable to fetch movie cast." },
        { status: response.status }
      );
    }

    const data = await response.json();

    const cast = (data.cast || [])
      .slice(0, 20)
      .map((person: {
        id: number;
        name: string;
        character: string;
        profile_path: string | null;
        order: number;
      }) => ({
        id: person.id,
        name: person.name,
        character: person.character,
        profile: person.profile_path
          ? `${IMAGE_BASE}/w185${person.profile_path}`
          : null,
        order: person.order,
      }));

    return NextResponse.json({ cast });
  } catch (error) {
    console.error("Movie credits error:", error);

    return NextResponse.json(
      { error: "Something went wrong while loading the cast." },
      { status: 500 }
    );
  }
}