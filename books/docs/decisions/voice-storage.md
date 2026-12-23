# Voice storage

## Context

Each tale has a recording of about 7.6 MB. The blog keeps its audio in a folder on the VPS outside git and the image, for the reasons of [audio-storage.md](/blog/docs/decisions/audio-storage.md). Files reach that folder through `blogaudio`, a user that logs in only over SFTP, as [audio-upload.md](/blog/docs/decisions/audio-upload.md) decides. A new user needs changes to the SSH config of the VPS as root. When a compose file mounts a folder that does not exist, Docker creates it for root by default, and `blogaudio` could not write there.

## Options

- In the image. Everything is in the repository and a deploy brings the voice along. Every recording stays in git and in every image, and every deploy moves all of them.
- A folder of its own, `/opt/services/whenparty/books/voice/`, with a user of its own. The books share nothing with the blog. It needs one more user, key and SSH block on the VPS.
- The folder `books/` inside the blog’s audio folder, mounted into the books container only. The user, the key and the host `blog-audio` serve as they are. The blog’s own container mounts the whole audio folder, and its nginx serves only files directly in it, so `/audio/books/` of the blog answers 404. The books share the upload user and the audio folder of the blog, so a change of either must take both projects into account.

## Decision

The folder `books/` inside the blog’s audio folder. Against the image, git and the deploys stay free of recordings. Against a folder of its own, the VPS needs no new user and no change of its SSH config. The container does not start when the folder is missing, `create_host_path: false`, so a deploy before the folder is made fails at once and leaves no folder that belongs to root.

## Consequences

- [docker-compose.yml](../../docker-compose.yml) and [nginx.conf](../../nginx.conf).
- The upload in [tales.md](../tales.md).
- [audio.md](/blog/docs/audio.md): whose the folder `books/` is.
