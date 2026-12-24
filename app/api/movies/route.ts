
import { NextRequest, NextResponse } from "next/server";

const BASE_URL = "https://api.themoviedb.org/3";

const endpoints: Record<string, string> = {
  trending: "/trending/movie/week",
  popular: "/movie/popular",
  topRated: "/movie/top_rated",
  nowPlaying: "/movie/now_playing",
  upcoming: "/movie/upcoming",
};

export async function GET(request: NextRequest) {
  const apiKey = process.env.TMDB_API_KEY;

  if (!apiKey) {
    return NextResponse.json(
      { error: "TMDB API key is missing." },
      { status: 500 }
    );
  }

  const params = request.nextUrl.searchParams;

  const category = params.get("category") || "trending";
  const search = params.get("search")?.trim();
  const page = Math.max(1, Number(params.get("page")) || 1);
  const genre = params.get("genre");
  const year = params.get("year");

  let endpoint: string;

  if (search) {
    endpoint = "/search/movie";
  } else {
    endpoint = endpoints[category] || endpoints.trending;
  }

  const query = new URLSearchParams({
    api_key: apiKey,
    language: "en-US",
    page: String(page),
    include_adult: "false",
  });

  if (search) query.set("query", search);
  if (genre) query.set("with_genres", genre);
  if (year) query.set("primary_release_year", year);

  // Genre and year filters need the discover endpoint.
  if (!search && (genre || year)) {
    endpoint = "/discover/movie";

    query.set("sort_by", "popularity.desc");
  }

  try {
    console.log("Category:", category);
    console.log("Endpoint:", endpoint);
    console.log("Search:", search);
    console.log("Page:", page);
    const response = await fetch(
      `${BASE_URL}${endpoint}?${query.toString()}`,
      { next: { revalidate: 1800 } }
    );

    if (!response.ok) {
      return NextResponse.json(
        { error: "Failed to fetch movies from TMDB." },
        { status: response.status }
      );
    }

    const data = await response.json();
    const today = new Date().toISOString().split("T")[0];

    const filteredResults =
      category === "upcoming"
        ? data.results.filter(
            (movie: { release_date: string }) =>
              movie.release_date && movie.release_date > today
          )
        : data.results;

     const movies = filteredResults.map((movie: {
      id: number;
      title: string;
      original_title: string;
      poster_path: string | null;
      backdrop_path: string | null;
      release_date: string;
      vote_average: number;
      overview: string;
      genre_ids: number[];
      popularity: number;
    }) => ({
      id: movie.id,
      title: movie.title,
      originalTitle: movie.original_title,
      poster: movie.poster_path
        ? `https://image.tmdb.org/t/p/w500${movie.poster_path}`
        : null,
      backdrop: movie.backdrop_path
        ? `https://image.tmdb.org/t/p/w1280${movie.backdrop_path}`
        : null,
      year: movie.release_date
        ? movie.release_date.slice(0, 4)
        : "N/A",
      rating: movie.vote_average,
      overview: movie.overview,
      genres: movie.genre_ids || [],
      popularity: movie.popularity,
      releaseDate: movie.release_date || null,
    }));

    return NextResponse.json({
      movies,
      page: data.page,
      totalPages: data.total_pages,
      totalResults: data.total_results,
    });
  } catch (error) {
  const message =
    error instanceof Error ? error.message : String(error);

  console.error("TMDB error:", message);

  return NextResponse.json(
    {
      error: "Something went wrong while fetching movies.",
      details: message,
    },
    { status: 500 }
  );
}
}
