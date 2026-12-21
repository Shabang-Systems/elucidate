# Working with agents

An agent can edit your slides directly. This example uses Codex. You can choose any other agent harness you like. Elucidate doesn’t rely on any harness-specific technology :)

## Open your presentation in Elucidate

1. [Create or open a presentation](../usage/editor.md#new-open-and-recent) in Elucidate.
2. Leave it open while the agent edits.

Elucidate updates links between files as the agent saves changes.

## Start Codex in the presentation folder

Your `.elucidation` file is also a folder.

1. Open Terminal.
2. Type `cd` followed by a space.
3. Drag your `.elucidation` file into Terminal.
4. Press <kbd>Enter</kbd> to enter the folder.
5. Type `codex` and press <kbd>Enter</kbd>.

## Tell Codex what to make

1. Describe the slides you want.
2. Check the result in Elucidate.

Elucidate 0.1.1 adds [AGENTS.md](../reference/agents/index.md) with offline instructions. If your agent skips them, paste this prompt.

<div class="agent-prompt">
<p id="agent-instructions">You’re inside an Elucidate presentation. Read <a href="../reference/storage.html">the deck format</a> before editing. Inspect the files here. Ask me what I want to make. Then edit this presentation in place. Preserve unrelated content, IDs and links.</p>
<button type="button" aria-describedby="agent-instructions">Copy prompt</button>
<span role="status"></span>
</div>

<script>
  document.querySelector(".agent-prompt button").onclick = async event => {
    const instructions = document.getElementById("agent-instructions");
    const reference = instructions.querySelector("a");
    const status = event.currentTarget.nextElementSibling;
    const text = instructions.textContent.replace(reference.textContent, () => reference.href);
    try {
      await navigator.clipboard.writeText(text);
      status.textContent = "Copied";
    } catch {
      reference.textContent = reference.href;
      window.getSelection().selectAllChildren(instructions);
      status.textContent = "Press ⌘C or Ctrl+C";
    }
  };
</script>
