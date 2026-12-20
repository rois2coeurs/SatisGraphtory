import { isLogisticOrContainer } from '../../graph/nodeKinds';
import { isStorageNode } from '../../graph/storage';

// User-facing names of nodes and links, shared by the inspector views.

// "Mk.2" of a node or link's current tier ('' when it has none).
export const tierLabel = (nodeOrLink) =>
    nodeOrLink.instance?.machine_version?.name || '';

// What a node makes: the recipe name, "Iron Ore (Pure)" for a miner,
// "Storage" or the splitter / merger name.
export function nodeTitle(node) {
    const data = node.data || {};
    if (isStorageNode(node)) return 'Storage';
    if (data.node) return `${data.recipe.item.name} (${data.purity})`;
    return data.recipe?.name || node.instance?.name || 'Machine';
}

// The machine of a node: "Constructor", "Miner", "Splitter", "Storage"...
export function machineName(node) {
    if (isStorageNode(node)) return 'Storage';
    // the class of splitters and mergers is "Logistic": name the node instead
    if (isLogisticOrContainer(node)) return node.data?.recipe?.name || node.instance?.name || 'Logistic';
    return node.machine?.name || node.instance?.name || 'Machine';
}

// Machine icon of a node (its tier's icon when it has one).
export const machineIcon = (node) => node.instance?.icon || node.machine?.icon;

// "Pipe" or "Belt".
export const linkKind = (link) =>
    link.instance?.transport_type === 'pipe' ? 'Pipe' : 'Belt';

// "Belt Mk.2"
export const linkTitle = (link) => `${linkKind(link)} ${tierLabel(link)}`.trim();
