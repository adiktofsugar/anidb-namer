<script lang="ts">
  import type { Snippet } from "svelte";

  interface Props {
    number: number;
    children: Snippet;
  }
  const { number, children }: Props = $props();
</script>

<section>
  <span class="number" aria-hidden="true">{number}</span>
  <div class="content">{@render children()}</div>
</section>

<style>
  section {
    display: flex;
    gap: var(--space-m);
    padding: var(--space-m) var(--space-l);
  }

  .number {
    flex: none;
    width: 1.6rem;
    height: 1.6rem;
    margin-top: 0.35rem;
    border-radius: 50%;
    background: var(--accent);
    color: var(--on-accent);
    font-weight: 600;
    line-height: 1.6rem;
    text-align: center;
  }

  .content {
    flex: 1;
    min-width: 0;
  }
</style>
