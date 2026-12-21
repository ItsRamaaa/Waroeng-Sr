# MongoDB stores the id as "_id"; the frontend expects "id". Convert on the way out.
def out(doc: dict | None) -> dict | None:
    if doc is None:
        return None
    d = {k: v for k, v in doc.items() if k != "_id"}
    d["id"] = doc["_id"]
    return d


def out_list(docs: list[dict]) -> list[dict]:
    return [out(d) for d in docs]
