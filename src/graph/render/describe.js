// Plain-language description of a node or a belt for the canvas tooltip
// (CanvasTooltip.vue): { title, lines: [{ text, status }] }, status being
// a key of constants.status or null. Reads the rates of the last analysis.
import { isLogisticOrContainer } from "../nodeKinds";
import { efficiencyStatus, isApproximate, linkItemStatus, nodeItemStatus } from "./status";
import { formatRate, tierLabel } from "./text";

// `itemName(id)` returns an item's display name.
const rate = (value) => formatRate(value) + "/min";

const machineName = (d) => {
    if (d.instance && d.instance.name) return d.instance.name;
    if (d.machine && d.machine.name) return d.machine.name;
    return "Node";
};

const inputLine = (item, name) => {
    const status = nodeItemStatus(item);
    if (!(item.actual > 0)) {
        return { text: `Receives no ${name}, needs ${rate(item.max)}`, status };
    }
    const received = `Receives ${rate(item.actual)} ${name}`;
    if (status === "ok") return { text: `${received}, uses all of it`, status };
    const difference = formatRate(Math.abs(item.actual - item.max));
    if (status === "over") {
        return { text: `${received}, uses ${rate(item.max)} (+${difference} surplus)`, status };
    }
    return { text: `${received}, needs ${rate(item.max)} (−${difference} short)`, status };
};

export const describeNode = (d, itemName) => {
    const lines = [];
    const throughput = d.itemThroughPut || {};
    const perMinute = d.itemsPerMinute || {};

    if (isLogisticOrContainer(d)) {
        const items = Object.keys(throughput);
        if (!items.length) lines.push({ text: "Nothing passes through yet", status: "idle" });
        items.forEach((id) => {
            lines.push({ text: `Passes ${rate(throughput[id].actual)} ${itemName(id)}`, status: null });
        });
        return { title: machineName(d), lines };
    }

    const recipe = d.data && d.data.recipe;
    const isExtractor = !!(d.data && d.data.node);
    const title = recipe && !isExtractor ? `${machineName(d)} · ${recipe.name}` : machineName(d);

    const efficiency = Math.round(100 * Math.max(0, Math.min(1, d.efficiency || 0)));
    lines.push({
        text: `Overclock ${Math.round(d.overclock ?? 100)}% · running at ${efficiency}%`,
        status: efficiencyStatus(d.efficiency),
    });

    if (isExtractor) {
        Object.keys(perMinute).forEach((id) => {
            lines.push({ text: `Mines ${rate(perMinute[id])} ${itemName(id)}`, status: null });
        });
        return { title, lines };
    }

    if (recipe) {
        lines.push({ text: `Makes ${rate(perMinute[recipe.item.id])} ${recipe.item.name}`, status: null });
        (recipe.byproducts || []).forEach((byproduct) => {
            lines.push({
                text: `Also makes ${rate(perMinute[byproduct.item.id])} ${byproduct.item.name}`,
                status: null,
            });
        });
    }
    Object.keys(throughput).forEach((id) => {
        lines.push(inputLine(throughput[id], itemName(id)));
    });
    return { title, lines };
};

export const describeLink = (d, itemName) => {
    const pipe = d.instance && d.instance.transport_type === "pipe";
    const tier = tierLabel(d.instance);
    const title = [pipe ? "Pipe" : "Belt", tier].filter(Boolean).join(" ");
    const throughput = d.itemThroughPut || {};
    const items = Object.keys(throughput);
    if (!items.length) {
        return { title, lines: [{ text: "Carries nothing yet", status: "idle" }] };
    }
    const lines = items.map((id) => {
        const item = throughput[id];
        const status = linkItemStatus(item);
        const name = itemName(id);
        let text =
            status === "ok"
                ? `Carries ${rate(item.actual)} ${name}, max ${rate(item.max)}`
                : `Asked to carry ${rate(item.actual)} ${name}, max ${rate(item.max)} (${formatRate(item.actual - item.max)} over capacity)`;
        if (isApproximate(item, d)) text += ", approximate (in a loop)";
        return { text, status };
    });
    return { title, lines };
};

// Accessible name of a node's <g> (aria-label), e.g. "Constructor Mk.1,
// Iron Rod, 134%", with ", underfed (54%)" or ", not running" when the
// machine doesn't run at full speed. Logistics give their name only.
export const nodeAriaLabel = (d, itemName) => {
    const name = machineName(d);
    if (isLogisticOrContainer(d)) return name;
    const recipe = d.data && d.data.recipe;
    const isExtractor = !!(d.data && d.data.node);
    const firstOutput = Object.keys(d.itemsPerMinute || {})[0];
    const product = recipe && !isExtractor
        ? recipe.name
        : firstOutput !== undefined ? itemName(firstOutput) : null;
    const parts = [name];
    if (product) parts.push(product);
    parts.push(Math.round(d.overclock ?? 100) + "%");
    const status = efficiencyStatus(d.efficiency);
    if (status === "under") {
        parts.push(`underfed (${Math.round(100 * Math.max(0, Math.min(1, d.efficiency)))}%)`);
    } else if (status === "idle") {
        parts.push("not running");
    }
    return parts.join(", ");
};
