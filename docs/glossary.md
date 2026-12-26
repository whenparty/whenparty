# Glossary

## Project

A top-level folder that the [map](/AGENTS.md) lists as a project, or a [subproject](#subproject) of one. The [specification rules](/docs/conventions/specs.md) say when a project needs a specification.

## Subproject

A project inside another project, such as [each game in `games/titles/`](/games/AGENTS.md) or [each folder in `temp-sites/projects/`](/temp-sites/AGENTS.md). The documentation of a project says which subprojects it has.

## Module

A part of a project, or of another module, that the documentation of the project names as a module, such as the [transport module](/games/platform/transport/AGENTS.md) of the games platform.

## Deployment

A folder that a [deploy workflow](/.github/docs/deploys.md) deploys on its own with its Compose file, `compose.yml` or `docker-compose.yml`, such as `www/` or `games/platform/signaling/`. A project can hold several deployments: `infra/` holds the proxy and the balance of traffic in `traffic/`, and in `games/`, each title, the index page, the signaling server in `platform/signaling/` and the TURN server in `platform/turn/` are deployments. File and variable names in code, such as `deploy-project.yml`, call a deployment a project. In [`temp-sites/`](/temp-sites/AGENTS.md), each subproject is one deployment, and `traefik/` is one more.

## Integration test

Unit, integration and end-to-end test are words for how much real code a test runs. A unit test runs the code it checks with fakes for the rest, such as a title's page with a fake netcode. An integration test runs code with the real side of a fake, such as a title with the netcode, or a page in a browser with real servers. An end-to-end test runs the built images behind the proxy. No rule depends on these words: the [testing rules](/docs/conventions/tests.md) say what a test checks and where it runs.

## Document

A Markdown file of the repository, other than a [post of the blog](/blog/docs/posts.md) in `blog/src/posts/`, which is a page of the site.
