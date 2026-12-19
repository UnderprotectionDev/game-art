import {
  createRootRoute,
  HeadContent,
  Outlet,
  Scripts,
} from "@tanstack/react-router";

import { Missing } from "@/features/product/ui/views/missing";

import "../landing.css";

function Root() {
  return (
    <html lang="en">
      <head>
        <HeadContent />
      </head>
      <body>
        <Outlet />
        <Scripts />
      </body>
    </html>
  );
}

export const Route = createRootRoute({
  component: Root,
  notFoundComponent: Missing,
  head: () => ({
    links: [{ rel: "icon", href: "/art/logo.svg" }],
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { title: "GameArtCraft" },
    ],
  }),
});
