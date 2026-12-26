import { Server, tool } from "https://gnlow.dev/lilmcp@0.0.0"
import * as z from "https://esm.sh/zod@4.6.7"

const HOME = Deno.env.get("HOME") ?? Deno.env.get("USERPROFILE") ?? ""
const BIN = Deno.env.get("OPTMEM_BIN") ?? `${HOME}/.optmem/memo`

async function memo(args: string[], stdin?: string): Promise<string> {
    const child = new Deno.Command(BIN, {
        args,
        stdin: "piped",
        stdout: "piped",
        stderr: "piped",
        env: Deno.env.toObject(),
    }).spawn()

    const w = child.stdin.getWriter()
    if (stdin !== undefined) await w.write(new TextEncoder().encode(stdin))
    await w.close()

    const { code, stdout, stderr } = await child.output()
    const out = new TextDecoder().decode(stdout).trimEnd()
    const err = new TextDecoder().decode(stderr).trimEnd()

    if (code !== 0) {
        throw new Error(`memo ${args[0] ?? ""} exited with ${code}\n${err || out}`)
    }
    return [out, err].filter(Boolean).join("\n") || "(ok)"
}

export default new class OptMem extends Server {
    name = "optmem"
    version = "0.1.0"

    @tool("Create the memory at ~/.optmem and print the setup block.", z.object({}))
    async init() {
        return await memo(["init"])
    }

    @tool(
        "Read your memory. Run this first, every session.",
        z.object({
            part: z.string().optional().describe("tree part or range, e.g. '1-2'"),
            T: z.number().int().optional().describe("zoom depth T"),
        }),
    )
    async wake({ part, T }: { part?: string; T?: number }) {
        const args = ["wake"]
        if (part !== undefined) args.push(part)
        if (T !== undefined) args.push(String(T))
        return await memo(args)
    }

    @tool("Record one memory: one short line.", z.object({ note: z.string() }))
    async note({ note }: { note: string }) {
        return await memo(["note", note])
    }

    @tool(
        "Do the pending compressions.",
        z.object({
            pairs: z
                .array(z.object({ id: z.string(), text: z.string() }))
                .optional()
                .describe("optional explicit compressions as [{ id, text }]"),
        }),
    )
    async nap({ pairs }: { pairs?: { id: string; text: string }[] }) {
        const args = ["nap"]
        for (const p of pairs ?? []) args.push(p.id, p.text)
        return await memo(args)
    }

    @tool("Search every memory ever recorded.", z.object({ regex: z.string() }))
    async recall({ regex }: { regex: string }) {
        return await memo(["recall", regex])
    }

    @tool(
        "Open a tree node: its two halves.",
        z.object({ lo: z.number().int(), hi: z.number().int() }),
    )
    async zoom({ lo, hi }: { lo: number; hi: number }) {
        return await memo(["zoom", `${lo}-${hi}`])
    }

    @tool(
        "Drop a bad summary; nap rebuilds it.",
        z.object({ lo: z.number().int(), hi: z.number().int() }),
    )
    async forget({ lo, hi }: { lo: number; hi: number }) {
        return await memo(["forget", `${lo}-${hi}`])
    }

    @tool(
        "Show this memory's sizes, or change one (NAME=N).",
        z.object({
            name: z.string().optional(),
            value: z.union([z.number(), z.string()]).optional(),
        }),
    )
    async config({ name, value }: { name?: string; value?: number | string }) {
        if (name !== undefined && value !== undefined) {
            return await memo(["config", `${name}=${value}`])
        }
        return await memo(["config"])
    }

    @tool(
        "Bulk-load dated memories (bootstrap only).",
        z.object({
            path: z.string().optional(),
            content: z.string().optional(),
        }),
    )
    async import({ path, content }: { path?: string; content?: string }) {
        if (path !== undefined) return await memo(["import", path])
        if (content !== undefined) {
            const tmp = await Deno.makeTempFile({ suffix: ".md" })
            try {
                await Deno.writeTextFile(tmp, content)
                return await memo(["import", tmp])
            } finally {
                await Deno.remove(tmp).catch(() => {})
            }
        }
        throw new Error("import: either `path` or `content` is required")
    }
}
