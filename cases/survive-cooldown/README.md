# When can a player dash again?

I wanted a rule I knew well enough to check a model’s reading of the compiled code. I picked the [cooldown in Survive](https://github.com/seaboose/Surge/blob/8ec22fafec65c70f8150de9044ec51bb5c6dcfb1/unreal/SurgeMovementLab/Source/SurgeMovementLab/LabCharacter.cpp#L310-L320). If I try to dash too soon, the timer makes me wait. What happens at exactly eight seconds?

This example isolates the timer. In the game, other checks can still stop me from dashing again, for instance if I’m already mid-dash.

## Read the plain build

The two x64 builds take the same inputs. In this Windows build, `xmm0` holds the current time and `xmm1` holds the deadline. MSVC compiled `!(now < deadline)` into the following instructions.

```asm
comisd xmm1, xmm0  ; compare the deadline with the current time
setbe  al          ; return true if the deadline is below or equal (finite inputs)
ret
```

When both inputs are eight seconds, the comparison sets the zero flag. The function returns true in `al`. I can dash as soon as the timer reaches the deadline.

## What survived compilation?

The second version represents “waiting” as byte `0x5A` and “ready” as `0xC3`. A volatile local keeps the intermediate store visible in optimized code. The same ordered comparison now selects a byte with a conditional move. At equality the move does not fire, so the function stores `0xC3` and later returns true.

```asm
comisd xmm1, xmm0
mov    eax, 0C3h
mov    ecx, 5Ah
cmova  eax, ecx             ; deadline > now selects waiting
mov    byte ptr [rsp+8], al
movzx  eax, byte ptr [rsp+8]
cmp    al, 0C3h
sete   al
ret
```

With `/O2 /fp:precise`, MSVC 19.44.35229 for Windows x64 emitted 8 bytes for the plain function and 32 for the encoded one. The extra instructions survived optimization.

Both executables passed the same nine checks. For each deadline (1, 8 and 64 seconds), the test program checks the timer a quarter-second early, exactly on time and a quarter-second late. These inputs are finite and exactly representable.

## Reproduce on Windows

From an x64 developer shell for Visual Studio with the C++ tools installed, open PowerShell in this case directory and run the following block. It only builds the included source. A different compiler version can emit different instructions.

```powershell
foreach ($variant in 0, 1) {
    cl /nologo /O2 /fp:precise "/DENCODE_STATE=$variant" "/Focooldown$variant.obj" "/Fecooldown$variant.exe" cooldown.cpp
    if ($LASTEXITCODE) { throw "Build failed for variant $variant" }
    & ".\cooldown$variant.exe"
    if ($LASTEXITCODE) { throw "Boundary check failed for variant $variant (exit $LASTEXITCODE)" }
    dumpbin /nologo /disasm "cooldown$variant.obj" | Select-String '^ready:' -Context 0,9
}
```

## What the model got wrong

I gave Qwen3 8B each compiled timer without the source. It read the rule as `now <= deadline`. I’d written `now >= deadline`. If I’d only tested the exact deadline, I would’ve given it full credit.

Across all nine inputs, the model scored **3/9 on each build**, even after feedback. It read the plain version backwards too, so I still can’t say how much the extra instructions mattered.

[Compare the predictions in Insight](https://seaboose.me/insight.html#paper-01-cooldown) · [Read the test results](https://github.com/seaboose/Insight/blob/main/examples/01-cooldown/Worked%20paper.md#L25)
