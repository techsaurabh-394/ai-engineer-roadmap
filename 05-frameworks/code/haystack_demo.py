"""A minimal stand-in for Haystack's component/pipeline model, stdlib only.

This is NOT the real `haystack-ai` package (no network, no LLM, no pip install). It mirrors the
real library's documented shape -- components declare named inputs/outputs, a `Pipeline` connects
one component's output socket to another's input socket, and the pipeline type-checks connections
and runs components in dependency order -- closely enough that the "typed, inspectable pipeline"
idea transfers. The retriever and generator below are both offline stand-ins: the retriever does
keyword overlap instead of embeddings, and the generator template-fills instead of calling an LLM.

Run:  python haystack_demo.py
"""


class Component:
    """Mirrors a Haystack component: declares named input sockets and output sockets, and a run() fn."""

    def __init__(self, name, inputs, outputs, run_fn):
        self.name = name
        self.inputs = set(inputs)
        self.outputs = set(outputs)
        self.run_fn = run_fn

    def run(self, **kwargs):
        missing = self.inputs - kwargs.keys()
        if missing:
            raise ValueError(f"{self.name}: missing required input(s) {sorted(missing)}")
        result = self.run_fn(**kwargs)
        extra = result.keys() - self.outputs
        if extra:
            raise ValueError(f"{self.name}: run_fn produced undeclared output(s) {sorted(extra)}")
        return result


class Pipeline:
    """Mirrors haystack.Pipeline: add_component + connect, with type checking on connect()."""

    def __init__(self):
        self.components = {}
        self.edges = []  # (src_name, src_socket, dst_name, dst_socket)

    def add_component(self, name, component):
        self.components[name] = component

    def connect(self, src, dst):
        """src/dst look like 'component_name.socket_name', matching Haystack's real connect() syntax."""
        src_name, src_socket = src.split(".")
        dst_name, dst_socket = dst.split(".")
        if src_socket not in self.components[src_name].outputs:
            raise ValueError(f"{src_name} has no output socket '{src_socket}'")
        if dst_socket not in self.components[dst_name].inputs:
            raise ValueError(f"{dst_name} has no input socket '{dst_socket}'")
        self.edges.append((src_name, src_socket, dst_name, dst_socket))

    def run(self, data):
        """data: {component_name: {input_socket: value}} for the pipeline's entry components."""
        outputs = {}
        order = self._topo_order()
        for name in order:
            comp = self.components[name]
            kwargs = dict(data.get(name, {}))
            for src_name, src_socket, dst_name, dst_socket in self.edges:
                if dst_name == name and src_name in outputs:
                    kwargs[dst_socket] = outputs[src_name][src_socket]
            outputs[name] = comp.run(**kwargs)
        return outputs

    def _topo_order(self):
        """Components with no incoming edge run first; a component runs only after everything
        that feeds it has already run. Simple Kahn's-algorithm topological sort."""
        deps = {name: set() for name in self.components}
        for src_name, _, dst_name, _ in self.edges:
            deps[dst_name].add(src_name)
        order = []
        remaining = set(self.components)
        while remaining:
            ready = sorted(n for n in remaining if deps[n] <= set(order))
            if not ready:
                raise ValueError("pipeline has a cycle or an unreachable component")
            order.extend(ready)
            remaining -= set(ready)
        return order


DOCS = [
    "Cats purr when they are content.",
    "Dogs bark to communicate with people.",
    "Cats also purr when they are anxious, not only when happy.",
]


def make_retriever(docs, top_k=2):
    def _run(query):
        scored = sorted(
            docs,
            key=lambda d: len(set(query.lower().split()) & set(d.lower().split())),
            reverse=True,
        )
        return {"documents": scored[:top_k]}
    return Component("retriever", inputs=["query"], outputs=["documents"], run_fn=_run)


def make_prompt_builder():
    def _run(documents, query):
        context = "\n".join(documents)
        return {"prompt": f"Context:\n{context}\nQuestion: {query}"}
    return Component("prompt_builder", inputs=["documents", "query"], outputs=["prompt"], run_fn=_run)


def make_generator():
    """Offline stand-in for an LLM generator: extracts the sentence containing the most query words."""
    def _run(prompt):
        context_lines = prompt.split("\n")[1:-1]  # strip "Context:" and "Question: ..." lines
        question = prompt.split("Question: ")[-1]
        best = max(context_lines, key=lambda line: len(set(question.lower().split()) & set(line.lower().split())))
        return {"replies": [best]}
    return Component("generator", inputs=["prompt"], outputs=["replies"], run_fn=_run)


def build_rag_pipeline():
    pipe = Pipeline()
    pipe.add_component("retriever", make_retriever(DOCS))
    pipe.add_component("prompt_builder", make_prompt_builder())
    pipe.add_component("generator", make_generator())
    pipe.connect("retriever.documents", "prompt_builder.documents")
    pipe.connect("prompt_builder.prompt", "generator.prompt")
    return pipe


if __name__ == "__main__":
    pipeline = build_rag_pipeline()
    query = "why do cats purr"
    result = pipeline.run({"retriever": {"query": query}, "prompt_builder": {"query": query}})
    print("retrieved documents:", result["retriever"]["documents"])
    print("prompt sent to generator:")
    print(result["prompt_builder"]["prompt"])
    print("generator reply:", result["generator"]["replies"])
