
import { NextRequest } from "next/server";

export async function GET(request: NextRequest) {
  const imageUrl = request.nextUrl.searchParams.get("url");

  if (!imageUrl) {
    return new Response("Image URL is required", { status: 400 });
  }

  try {
    const parsedUrl = new URL(imageUrl);

    // Only allow TMDB image URLs.
    if (
      parsedUrl.hostname !== "image.tmdb.org" ||
      !parsedUrl.pathname.startsWith("/t/p/")
    ) {
      return new Response("Invalid image URL", { status: 400 });
    }

    const response = await fetch(parsedUrl.toString(), {
      next: { revalidate: 3600 },
    });

    if (!response.ok) {
      return new Response("Could not fetch movie image", {
        status: response.status,
      });
    }

    const image = await response.arrayBuffer();

    return new Response(image, {
      headers: {
        "Content-Type": response.headers.get("content-type") || "image/jpeg",
        "Cache-Control": "public, max-age=3600, s-maxage=3600",
      },
    });
  } catch {
    return new Response("Invalid image request", { status: 400 });
  }
}
