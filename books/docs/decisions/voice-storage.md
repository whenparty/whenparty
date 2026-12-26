# Voice storage

## Context

Each tale has a recording of about 7.6 MB, and a [movie](movies.md) also has a video of about 109 MB. The blog keeps its audio in a folder on the VPS outside git and the image, for the reasons of [audio-storage.md](/blog/docs/decisions/audio-storage.md). Files reach that folder through `blogaudio`, a user that logs in only over SFTP, as [audio-upload.md](/blog/docs/decisions/audio-upload.md) decides. Every movie reaches its viewers through Cloudflare, whose [terms](https://www.cloudflare.com/service-specific-terms-application-services/) let it limit video that a free plan serves from a server of one’s own. A new user needs changes to the SSH config of the VPS as root. When a compose file mounts a folder that does not exist, Docker creates it for root by default, and `blogaudio` could not write there.

## Options

- In the image. Everything is in the repository and a deploy brings the voice along. Every recording stays in git and in every image, and every deploy moves all of them.
- A folder of its own, `/opt/services/whenparty/books/voice/`, with a user of its own. The books share nothing with the blog. It needs one more user, key and SSH block on the VPS.
- The folder `books/` inside the blog’s audio folder, mounted into the books container only. The user, the key and the host `blog-audio` serve as they are. The blog’s own container mounts the whole audio folder, and its nginx serves only files directly in it, so `/audio/books/` of the blog answers 404. The books share the upload user and the audio folder of the blog, so a change of either must take both projects into account.
- For movies, R2, the storage of Cloudflare, on a host of its own. Cloudflare then has no reason to limit them, and they take nothing of the disk and the traffic of the VPS. It needs a payment card, one more host and one more place to upload to.

## Decision

The folder `books/` inside the blog’s audio folder. Against the image, git and the deploys stay free of recordings and movies. Against a folder of its own, the VPS needs no new user and no change of its SSH config. The container does not start when the folder is missing, `create_host_path: false`, so a deploy before the folder is made fails at once and leaves no folder that belongs to root. Against R2, movies stay on the VPS while they have few viewers: one place for every recording outweighs the risk that Cloudflare limits them. Cloudflare keeps the movies in its cache like the recordings. Without that, nginx would check the [country](../movie-countries.md) of every request, but each showing would take 109 MB of the [1000 GB a month](/games/platform/docs/decisions/turn-traffic-limit.md) that the plan of the VPS includes.

## Consequences

- [docker-compose.yml](../../docker-compose.yml) and [nginx.conf](../../nginx.conf).
- The uploads in [tales.md](../tales.md).
- [audio.md](/blog/docs/audio.md): whose the folder `books/` is.
