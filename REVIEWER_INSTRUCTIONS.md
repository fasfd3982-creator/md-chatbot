# Reviewer Instructions

### Notes

**IMPORTANT: Please run this in Google Chrome. It uses the FileSystem API, which isn't available in all browsers**

**Disclaimer**: Sometimes, the page might get stuck on white when you reload it. This is usually because of a quirk with the FileSystem API, and the page is having trouble reading the saved settings. Just reload once or twice again. If it doesn't go away after 3-4 reloads, clear **ALL** the content of the `reviewer-output-folder` and try again. Also, sometimes the FileSystem API handle becomes "stale". In this scenario, just press the button with the red text "re-scan folders (required)", allow the permissions again, and then reload the page.

**Quirkiness**: Similar to the disclaimer above, sometimes weird things happen. The AI might bug out, a file might be acting up, etc. If something goes wrong, before rejecting the ship or deflating, please first reload the page, try again (whatever you were doing), or, worst case scenario, clear the whole output folder and start from the start. Also, my API key might hit its daily limit, so if something's acting up, also please check the next day to see if it's working then.

### Instructions

Hey! Please follow these instructions so you can properly review my project.

First, download the `reviewer-files.zip` file, and unzip it. It should contain 2 folders - `reviewer-input-folder` and `reviewer-output-folder`. `reviewer-input-folder` should also contain a few `markdown` files (extension: `.md`), with titles formatted as `YYYY-MM-DD.md`. **Disclaimer**: The example files are AI-generated. For obvious reasons, I'm not including my own files, and so I had to get them from somewhere.

Anyways, now go to the GitHub page (the demo link). Click the button on the top bar that says "pick input folder", and select `reviewer-input-folder`, and allow the browser to read the files. Do the same for the button that says "pick output folder" - select `reviewer-output-folder`, and allow the browser to read _and write_ the files in it. Once you've done both of those, if there's still a button with red text saying to re-scan the folders, reload the page.

After that, just test it however you would! To go through the main functionalities, follow this list:

- **IMPORTANT:** In the top-left corner, there should be an input with the text "Password (invalid):" next to it. In the input, enter the password that I put in the reviewer notes. This will allow you to use the backend (for all of the other steps) without hitting errors, since I don't want to give usage of my API key through this to anyone.
- Press the censor button to censor all of the input files, and check them out in the output folder.
- Press the summarize button to summarize all of the censored files, and check them out in the `SUMMARIES.JSON` file in the output folder.
- Send a message to the AI in the panel. Ask it anything - e.g. "What do I like to do?". Keep in mind, these are based off of the example files provided in `reviewer-input-folder`.
- Archive a chat - right click a chat in the sidebar and archive it!
- Unarchive a chat - click on the button on the top that says "Open Archive Folder", and press the Restore button on the chat that you archived.
- Change the theme: press the Change Theme button in the top, preview the themes, and pick one you like.
