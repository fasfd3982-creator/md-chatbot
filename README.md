# MD Chatbot

See [this document](USAGE.md) for information on how to use this setup yourself. Uses a BYOK system.

## Commits

| Name                   | Hours Gained  | Total Hours | Notes / details                                                                                             |
| ---------------------- | ------------- | ----------- | ----------------------------------------------------------------------------------------------------------- |
| Archiving              | \+ 2.6 hours  | 29.5 hours  | Included in those 2.6 hours were also MD parsing, styling, and tool calls - lots of work in just 2.6 hours! |
| Batched Number Messups | \+ 1.3 hours  | 26.9 hours  | Fixed a really big bug, which actually wasn't that hard to fix                                              |
| README Update          | \+ 1.7 hours  | 25.6 hours  | Wrote up all of the "documentation" in the README. Very informal documentation.                             |
| Stage 3 working        | \+ 0.9 hours  | 23.9 hours  | Stage 3 is working! Pretty proud of that. Don't worry about the fact that messages don't render...          |
| Bugfixes and lots more | \+ 4.0 hours  | 23.0 hours  | I keep forgetting! Anyways, styling and bugfixes, really need to be better w/ the table                     |
| Styling & Themes       | \+ 3.2 hours  | 19.0 hours  | I think I forgot about the table again. Anyways, themes, nice styling, and more!                            |
| Stage 1 & 2            | \+ 11.0 hours | 15.8 hours  | I forgot about this table, there was more stuff in between this and the last commit                         |
| Chunking p1            | \+ 1.4 hours  | 4.8 hours   | Worked on chunking, created a sync branch                                                                   |
| Lots of Stuff          | \+ 3.4 hours  | 3.4 hours   | Helper functions, prompt engineering, and README stuff                                                      |

## Description

The basic idea of this system is that it uses 3 main stages, and 1 extra 'mini-stage'. Each stage uses its own model to not use an excessively OP model for basic summarizing, or a really basic model for more complex tasks. It pairs those stages with a clean interface, with 5 different themes the user can toggle between and preview at a glance.

I created this because I have daily journals - I write down what happened on that day in Markdown, using Obsidian (free markdown editor). I used to have paper journals, but that was harder (because writing takes longer, as well as it being messier). At one point, I shifted to digital journals, and one point that I thought of was being able to analyze my journals using AI. Problem with that is that I couldn't do that without telling a company my whole life story. Anyways, now that I'm a lot better at coding, I had the brilliant idea to make this.

## Stages

### Stage 1

Stage 1 is censoring. It takes the input files and chunks them into smaller pieces. Chunking has 2 benefits; 1), it makes the lightweight stage 1 model need to hold less context while responding, which can help with accuracy, while also 2) giving the model less uncensored data to work with. That protects the user's privacy, because it means the Stage 1 model never has the full data for a journal (unless you have a really short file).

For splitting the file into chunks, the script uses a simple algorithm - split on newlines. If a chunk is over 1000 characters after the newline split, then it's split more, by finding the whitespace closest to the middle, and splitting there. It also prevents against infinite loops by starting at length / 8 instead of 0. Finally, it also stops if the length from the midpoint is more than the best length so far, because that means that it's not going to find a better point. (e.g. if it's trying to split "this is an example string", which has a length of 25, it would start at "th**i**s is an example string", go all the way to "this is an example stri**n**g", and pick to split on the space in between **an** and **example**.)

Then, the script batches all the chunks into sets of 5, sends them off to the backend where the Stage 1 model censors them, and then writes the newly censored files to the output folder. It also shifts the actual dates into the future, so they can't be matched up with real-life events.

Since this stage usually takes the longest (each file can have anywhere from 5 to 10 chunks), it only censors files that have been changed since the last time they were censored, and stores them in SETTINGS.JSON. See [this section](#storage) for more info on this.

### Stage 2

Stage 2 is summarizing. Since the Stage 3 model would have a hard time operating with 200+ files that are each a few KB, this step shrinks down the payload by a lot, while still keeping important details. It just sends over the files from the output folder, in batches of 5 just like Stage 1, and takes the summaries. Each summary contains the summary itself, as well as other metadata, such as the mood, themes, and ratings like "fun" or "unusualness".

### Stage 3

Stage 3 is the actual part that you see. This is conversing with an intelligent model (in my case, I chose Claude Sonnet, because it's my fav ai). All of the summaries are sent to the server, which are then packed into a prompt, as well as your question. And it isn't just 1 chat per question - it's an actual chatbot interface, where you can ask follow-up questions. It also has a tool to read a full entry, but it requires the user's permission before the content is sent back. Furthermore, markdown is rendered in the browser safely, making the interface and responses look nicer.

### Stage 4 (mini-stage)

This isn't a full standalone stage, but it's called Stage 4 because that's how my server code was structured. All that this stage does it use its own model (in my case, I chose the same model as Stage 2) to get a name and description for the chat based on the query you gave in Stage 3 when starting the chat. E.g. if you say something like "How have I changed throughout the past year?" the name and description would be something like "Changes throughout past year" / "The user asked how they've changed throughout the past year."

## Storage

I started on this program with the idea of being able to store everything in localStorage, since that's what I had done for my programs before. However, localStorage has a ~5MB cap, and can only store things such as strings (which would mean that on every page load you'd have to pick your folders again). Thus, I decided to use IndexedDB. However, IndexedDB has awkward usage, and is also dependent on the browser - meaning that if you used another computer, or even just cleared your browser data, all of the output content would be deleted. Thus, I decided to use actual files (while still keeping IndexedDB for just the folder handles).

Since it uses an output folder and standard .md and .json files, all of the data generated can be inspected, changed, and deleted whenever you want. Furthermore, if you want to transfer your data to another device instead of rerunning Stages 1 and 2, or because you want to keep your chats, you can just transfer over the folder.

To clean up your chats, right clicking on them in the sidebar opens up a popup that allows you to "archive" them. Archiving is similar to deleting them, as they're gone from the sidebar, but in reality they're moved into another subfolder in the chosen output folder. You can then unarchive them in the archive popup, and still view them in the file explorer.

## UI/Interface

As noted in the [description](#description), the site has a clean interface. It has a sidebar to switch between chats, or create a new chat, buttons on the top to censor and summarize, and to change the theme. For the theme, it shows a clean popup with the names of each theme and a preview of each, featuring how buttons, text, and headers will look like with it.

## AI Disclaimer

I used AI for the boilerplate functions (such as writeFile/readDir, since I don't know how to use the low-level direct Filesystem API, or the IndexedDB handlers, since those have some weird handling), as well as the boilerplate for the server, since I don't know how Node.JS direct syntax, as well as the promptAi function in the server, since I also don't know the correct format for Openrouter API requests.

I also used AI for debugging, when I was running into weird issues that I couldn't diagnose, such as weird writing. However, recently I've been able to do more debugging myself - whether that's because I'm getting better, or because the issues have been more straightforward, I don't know.

## Screenshots

This section is just to show the interface via images.

![main-interface](./images/main-interface.png)

![theme-picker](./images/theme-picker.png)
