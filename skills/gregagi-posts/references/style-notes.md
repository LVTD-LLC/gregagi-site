# gregagi-site post style notes

Use these notes when drafting or heavily revising blog posts for gregagi-site.

## Reader model

Assume the reader is:

- technical or at least product/ops literate
- short on time
- interested in practical leverage
- willing to read depth, but only if it pays off

Do not write like the reader needs a textbook introduction.

## House style signals from existing posts

### 1. Start from tension, not topic definition

Better:

- start with drift, confusion, friction, hidden failure modes, bad defaults
- then give the model or policy that resolves it

Worse:

- start by defining the topic in generic terms
- spend multiple paragraphs warming up before making a point

### 2. Prefer operator framing

The useful lens is usually one of these:

- what breaks
- what scales badly
- what to standardize
- which path should be authoritative
- when one option beats another
- how to avoid drift

Posts should feel like they came from real operational contact with the problem.

### 3. Use structure to reduce cognitive load

Good structures for this site:

- problem → model → policy → failure modes → checklist → takeaway
- confusion → distinction → recommended default → exceptions
- symptom → root cause → operational fix

### 4. Keep section headings practical

Prefer headings that help a scanner answer a question:

- `Where OpenClaw actually looks for skills`
- `So, will repo-local skills work?`
- `Common failure modes`
- `The host-machine policy I recommend`

Avoid vague headings like:

- `A few thoughts`
- `Background`
- `Some context`

## Specific lessons from the skills post review

### Remove explanatory padding

The removed sections were useful signals:

- `Human TL;DR` was judged unnecessary and not especially actionable.
- `First, what a skill actually is` was judged too basic for the post’s target reader.

General rule:

- if the reader can follow the post without a summary block, skip the summary block
- if a definition does not unlock the rest of the post, skip the definition

### Simplify unclear claims aggressively

If a line feels fuzzy, overly compressed, or possibly wrong:

- rewrite it in plainer language, or
- remove it

Do not keep a sentence just because it sounds smart.

### Put the most useful truth near the surface

In the skills post, the highest-value information was not “where to discover skills.”
It was the actual load order, precedence, and operational implications.

General rule:

- move the most decision-relevant information closer to the top
- keep lower-value scene-setting short

### Ground platform claims in docs

When writing about OpenClaw behavior:

- verify claims against docs or source
- make that grounding visible when useful
- avoid sounding hand-wavy about mechanics

## Tone guardrails

Keep:

- practical conviction
- earned specificity
- directness
- calm authority

Avoid:

- hype
- smugness
- faux-profundity
- motivational fluff
- broad claims not tied to concrete behavior

## Final test

A finished post should make a strong reader think something like:

- `Yes, this person has actually dealt with this.`
- `I know what to do differently now.`
- `This was tighter than most blog posts on this topic.`
