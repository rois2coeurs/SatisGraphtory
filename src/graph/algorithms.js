export const strongly_connected_components_standalone = function (graph) {
    const index_counter = ["0"];
    const stack = [];
    const lowlink = {};
    const index = {};
    const result = [];

    const _strong_connect = function (node) {
        index[node] = index_counter[0];
        lowlink[node] = index_counter[0];
        index_counter[0] = (parseInt(index_counter[0], 10) + 1).toString();
        stack.push(node);

        const successors = graph[node] || [];
        successors.forEach((successor) => {
            if (!Object.keys(index).includes(successor)) {
                _strong_connect(successor);
                if (
                    lowlink[node] === undefined ||
                    lowlink[successor] === undefined
                ) {
                    throw new Error(
                        "Not defined: " +
                            node +
                            " " +
                            successor +
                            " " +
                            JSON.stringify(lowlink),
                    );
                }
                lowlink[node] = Math.min(
                    parseInt(lowlink[node], 10),
                    parseInt(lowlink[successor], 10),
                ).toString();
            } else if (stack.includes(successor)) {
                if (
                    lowlink[node] === undefined ||
                    lowlink[successor] === undefined
                ) {
                    throw new Error(
                        "Not defined: " +
                            node +
                            " " +
                            successor +
                            " " +
                            JSON.stringify(lowlink) +
                            " " +
                            JSON.stringify(index),
                    );
                }
                lowlink[node] = Math.min(
                    parseInt(lowlink[node], 10),
                    parseInt(index[successor], 10),
                ).toString();
            }
        });

        if (lowlink[node] === index[node]) {
            const connected_component = [];
            while (true) {
                const successor = stack.pop();
                connected_component.push(successor);
                if (successor === node) break;
            }
            result.push(connected_component.slice());
        }
    };
    Object.keys(graph).forEach((node) => {
        if (!Object.keys(index).includes(node)) {
            _strong_connect(node);
        }
    });

    return result;
};
