
import { NextRequest, NextResponse } from "next/server";

const ANILIST_URL = "https://graphql.anilist.co";

const STAFF_QUERY = `
  query AnimeStaff($id: Int!) {
    Media(id: $id, type: ANIME) {
      staff(sort: RELEVANCE, page: 1, perPage: 50) {
        edges {
          role
          node {
            id
            name {
              full
              native
            }
            image {
              large
            }
            siteUrl
          }
        }
      }
    }
  }
`;

function isWritingRole(role: string) {
  const value = role.toLowerCase();

  return (
    value.includes("story") ||
    value.includes("script") ||
    value.includes("screenplay") ||
    value.includes("scenario") ||
    value.includes("series composition") ||
    value.includes("written by") ||
    value.includes("original creator")
  );
}

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    const animeId = Number(id);

    if (!Number.isInteger(animeId) || animeId <= 0) {
      return NextResponse.json(
        { message: "Invalid anime ID." },
        { status: 400 },
      );
    }

    const response = await fetch(ANILIST_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify({
        query: STAFF_QUERY,
        variables: { id: animeId },
      }),
      next: { revalidate: 3600 },
    });

    if (!response.ok) {
      return NextResponse.json(
        { message: "Could not retrieve anime staff." },
        { status: 502 },
      );
    }

    const payload = await response.json();

    if (payload.errors?.length) {
      console.error("AniList staff errors:", payload.errors);

      return NextResponse.json(
        { message: "Could not retrieve anime staff." },
        { status: 502 },
      );
    }

    const edges = payload.data?.Media?.staff?.edges ?? [];

    const writers = edges
      .filter(
        (edge: { role?: string }) =>
          edge.role && isWritingRole(edge.role),
      )
      .map(
        (edge: {
          role: string;
          node: {
            id: number;
            name: {
              full: string;
              native?: string | null;
            };
            image?: {
              large?: string | null;
            };
            siteUrl?: string;
          };
        }) => ({
          id: edge.node.id,
          name: edge.node.name.full,
          nativeName: edge.node.name.native ?? null,
          image: edge.node.image?.large ?? null,
          role: edge.role,
          siteUrl: edge.node.siteUrl ?? null,
        }),
      );

    return NextResponse.json(
      { writers, source: "AniList" },
      {
        headers: {
          "Cache-Control":
            "public, s-maxage=3600, stale-while-revalidate=7200",
        },
      },
    );
  } catch (error) {
    console.error("Anime staff request failed:", error);

    return NextResponse.json(
      { message: "Anime staff is temporarily unavailable." },
      { status: 500 },
    );
  }
}
