# Durham University Young Greens

A static Eleventy site with a DUYG navigation page, Drinks & Discussion motions, and a Book Club recommendation shelf. GitHub Pages routes use the `/duyg/` prefix and the site uses the existing Supabase project from the original motions site.

The GitHub Pages project URL is `https://ssilents.github.io/duyg/` because the repository is named `duyg`.

## Run locally

```sh
npm install
npm run dev
```

## Enable community submissions and comments

In the Supabase SQL Editor for the existing project, run [`supabase-duyg-migration.sql`](supabase-duyg-migration.sql). Anonymous authentication must also be enabled in Supabase Authentication settings. The migration adds motion comments, book recommendations, book votes, and row-level security policies, including administrator-only book deletion.

The original `motions`, `motion_reactions`, and `admin_users` tables must already exist. Book moderation uses the existing GitHub OAuth provider and `admin_users` membership list. The browser uses the project's publishable key; it does not contain a service-role key.

In Supabase **Authentication → URL Configuration**, set the Site URL to `https://ssilents.github.io/duyg/` and add both `https://ssilents.github.io/duyg/drinks-and-discussion/` and `https://ssilents.github.io/duyg/book-club/` to the allowed Redirect URLs. Admin sign-in returns to the page where it was started.

## Publish

Push this project to the repository's `main` branch and enable GitHub Pages with **GitHub Actions** as the build and deployment source. The workflow builds the site and publishes `_site`.