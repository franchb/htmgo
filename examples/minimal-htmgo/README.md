Minimal example that just uses htmgo for html rendering / js support and nothing else.

Removes automatic support for:

1. live reloading
2. tailwind recompilation
3. page/partial route registration
4. Single binary (since /public/ assets is required to be there), normally htmgo uses the embedded file system in other examples such as https://github.com/franchb/htmgo/blob/master/templates/starter/assets_prod.go

## Run locally

From this directory, use Go 1.27.5 or later to build and run the example with its own module dependencies.

```sh
GOWORK=off go run .
```

Open [localhost on port 3000](http://localhost:3000/). Keep the `public` directory alongside the app so it can serve the static files.
