
import { NextRequest, NextResponse } from "next/server";

const BASE_URL = "https://api.themoviedb.org/3";
const IMAGE_BASE = "https://image.tmdb.org/t/p";

// TMDB TV genre IDs considered relevant to the drama collection.
const DRAMA_GENRE_IDS = [18, 10766];

type TMDBCredit = {
  id: number;
  title?: string;
  name?: string;
  original_title?: string;
  original_name?: string;
  poster_path: string | null;
  release_date?: string;
  first_air_date?: string;
  character?: string;
  vote_average?: number;
  popularity?: number;
  genre_ids?: number[];
};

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
        { error: "Invalid person ID." },
        { status: 400 }
      );
    }

    const source =
      request.nextUrl.searchParams.get("source") === "dramas"
        ? "dramas"
        : "movies";

    const creditsEndpoint =
      source === "dramas" ? "tv_credits" : "movie_credits";

    const [personResponse, creditsResponse] = await Promise.all([
      fetch(
        `${BASE_URL}/person/${id}?api_key=${apiKey}&language=en-US`,
        { next: { revalidate: 86400 } }
      ),
      fetch(
        `${BASE_URL}/person/${id}/${creditsEndpoint}?api_key=${apiKey}&language=en-US`,
        { next: { revalidate: 86400 } }
      ),
    ]);

    if (!personResponse.ok || !creditsResponse.ok) {
      return NextResponse.json(
        { error: "Unable to fetch actor information." },
        { status: 404 }
      );
    }

    const person = await personResponse.json();
    const credits = await creditsResponse.json();

    let titles = (credits.cast || []) as TMDBCredit[];

    // Only include relevant drama/soap TV shows.
    if (source === "dramas") {
      titles = titles.filter((title) =>
        title.genre_ids?.some((genreId) =>
          DRAMA_GENRE_IDS.includes(genreId)
        )
      );
    }

    // Remove duplicate titles.
    const uniqueTitles = Array.from(
      new Map(
        titles
          .filter((title) => title.id && (title.title || title.name))
          .map((title) => [title.id, title])
      ).values()
    );

    const formattedTitles = uniqueTitles
      .sort(
        (a, b) => (b.popularity || 0) - (a.popularity || 0)
      )
      .map((title) => ({
        id: title.id,
        title: title.title || title.name || "Untitled",
        originalTitle:
          title.original_title ||
          title.original_name ||
          title.title ||
          title.name ||
          "Untitled",
        poster: title.poster_path
          ? `${IMAGE_BASE}/w342${title.poster_path}`
          : null,
        year:
          (
            title.release_date ||
            title.first_air_date ||
            ""
          ).slice(0, 4) || "N/A",
        character: title.character || "",
        rating: title.vote_average || 0,
      }));

    return NextResponse.json({
      person: {
        id: person.id,
        name: person.name,
        biography: person.biography || "",
        birthday: person.birthday || null,
        placeOfBirth: person.place_of_birth || null,
        profile: person.profile_path
          ? `${IMAGE_BASE}/h632${person.profile_path}`
          : null,
        knownFor: person.known_for_department || "Acting",
      },
      movies: source === "movies" ? formattedTitles : [],
      dramas: source === "dramas" ? formattedTitles : [],
      source,
    });
  } catch (error) {
    console.error("Actor profile error:", error);

    return NextResponse.json(
      { error: "Something went wrong while loading the actor profile." },
      { status: 500 }
    );
  }
}
