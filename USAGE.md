# Usage Instructions

For Hack Club reviewers, use the password supplied in the reviewer notes in the "Password" section on the website

For others, follow these steps to utilize this setup on your own.

1. Either clone the GitHub repo, or download the `index.html` file.

2. In any text or code editor, open `index.html` and find these lines:
  ```js
  API_KEY = null;
  API_ENDPOINT = null;
  ```

3. Set `API_KEY` to your own AI API key, and `API_ENDPOINT` to your AI provider's endpoint.
   1. Note that if you use a different provider instead of OpenRouter, the AI models might not be available. In this case, go to 
   ```js
   MODELS_TO_USE = [
    ["liquid/lfm-2.5-24b-a2b", "deepseek/deepseek-v4-flash"], 
    ["~anthropic/claude-haiku-latest", "openai/gpt-6-luna"], 
    ["~anthropic/claude-sonnet-latest"]
   ]
    ```
    and change the options to what models you would like to use. In the first inner `[]`, provide a list of models to use for Stage 1, censoring. In the second inner `[]`, provide a list of models to use for Stage 2, summarizing. In the third inner `[]`, provide a list of models to use for Stage 3, chatting. My personal choices are already provided. I recommend that you use a dirt-cheap model for Stage 1, a budget model for Stage 2, and then your personal favorite model for Stage 3, as long as it's not insanely pricey.
      1. If you want to use just one model, it still requires the `[` and `]` brackets - just provide one model in the list.

    2. Remember to wrap your API key and endpoint in quotes, such as `"sk-or-v1-42..."` for your API key and `"https://openrouter.ai/api/v1"` for your endpoint. 

4. That's it! Now, all requests will be sent on your own API key and to your API endpoint. Check out [this](#hosting-the-file) for instructions on how to host the file locally.

## Privacy Concerns

Since the local hosting setup from above will still send all the files to my endpoint, for maximum privacy, follow this setup. It'll allow you to send all the requests on your own machine, skipping my server entirely, but requires more setup.

1. Download the `local.html` file. This has the API key, API provider, and fetching code hardcoded into the file. For this reason, NEVER share the file unless you've removed your API key from it, otherwise you might compromise the key.
   1. If you want to run the server as well, you'll have to download `ai-server.js`, set your API key and API endpoint in a `.env` file or hardcoded in the server script, and find somewhere to run it. You can either use a cloud hosting platform such as Vercel or Railway (just suggestions), or self host it on your local machine.

2. Follow steps 2-4 in the instructions above for how to set your API key and how to set your preferred models. Check out [this](#hosting-the-file) for instructions on how to host the file locally.

## Hosting the file

Sometimes, if you just open the file in a web browser, such as `file:///C:/Users/Me/index.html`, your browser might block `fetch()` requests. In that case, use either `python -m http.server` to host it locally, or using the VS Code Live Server extension. There are other ways to run it, but these two are my favorites, and they're pretty easy/straightforward.