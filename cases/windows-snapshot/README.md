# Windows snapshot recovery on an isolated clone

The first restore left a sentence I’d added to a text file after taking the snapshot. The change was still visible in the editor and on disk.

On a later attempt, the virtualization software rejected a restore while the snapshot was still in progress. I didn’t record when the first snapshot finished, so I can’t attribute the first result to the same timing issue.

Restoring the snapshot in a separate operation brought back the original sentence. I shut down the clone and checked the remaining recovery points. This verified one file on one disposable clone. I didn’t repeat the sign-in identity check or verify the rest of the machine.

For a repeat test, I’d save the original file hash and record when each operation starts and finishes. That would let me verify the file contents and check for overlap.

*Adapted from my lab notes. I’ve omitted the machine identifiers and screenshots.*
