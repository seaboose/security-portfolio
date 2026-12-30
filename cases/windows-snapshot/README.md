# Verifying a Windows snapshot restore with a saved file

Restoring the clone in a separate operation brought back the original sentence. I checked one file on one disposable Windows clone. I didn’t repeat the sign-in identity check or verify the rest of the machine.

The first restore was misleading. I’d changed the sentence after taking the snapshot, and when I reopened Windows the edit was still there. I checked the file on disk too, and it matched the editor.

On another attempt the virtualization software rejected the restore because it was still taking a snapshot. That message explained the rejected request. I have no record of when the first snapshot finished, so I can’t say whether timing caused the earlier failure.

Once the separate restore succeeded, I shut down the clone and checked the remaining recovery points. Next time I’ll record a hash of the original file and the completion time of each operation.

*I adapted this account from my lab notes with help from Codex. Machine details and screenshots remain private.*
