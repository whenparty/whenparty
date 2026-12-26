# When Party books

Voiced fairy tales at [books.when.party](https://books.when.party). Andrew makes up the tales in Russian, Claude writes them out and animates them, and NotebookLM makes the voice.

The front page is in English and leads to a shelf, Andrew’s Books. A press on a book takes it off the shelf. It opens, its paper stage rises from the pages, and the voice starts. The reader can pause, turn the pages, turn the voice off and turn on the text that the voice is reading, with a mouse, a finger or the keyboard. The last page names who made the tale. Some books open as a cartoon, with a slider in place of the pages and the whole text beside the picture, and some as an accordion, a folded strip of drawings on a sunlit table along which the camera goes with the voice. Each tale has a page of its own too, with the whole text and a plain audio player, so that a link to it can be shared.

The shelf can be put on the Home Screen of a phone as an app, and the line «Слушать без интернета» under it shows how. The app opens without the internet once it has stayed open with it for about ten seconds, in which it stores its files. The text of every tale can then be read in it. A button in the open book stores the whole tale, so that it also plays without the internet; a cartoon has no such button, and without the internet its book leads to its text.

```mermaid
flowchart LR
  tale["folder of a tale: text, scenes, pictures"] --> build[Eleventy and Vite build]
  theatre["paper theatre and accordion, shared by the tales"] --> build
  build --> image[nginx image]
  image --> container[books container]
  voice["voices and cartoons on the VPS"] --> container
  visitor[Visitor] --> cloudflare[Cloudflare]
  cloudflare --> proxy[nginx proxy]
  proxy --> container
```

A tale is a folder with its text, its scenes and its pictures, as [tales.md](docs/tales.md) says. The shelf and the buttons are the same for every tale, and the theatre for every paper tale, as [site.md](docs/site.md) says. An accordion is drawn by a script of its own in place of the theatre. A cartoon is a video, and some countries get only its voice and its text, as [movie-countries.md](docs/movie-countries.md) says. The recordings and the cartoons are not in the repository: they lie in a folder on the VPS that the container reads, as [voice-storage.md](docs/decisions/voice-storage.md) explains.
