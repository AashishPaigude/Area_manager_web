from typing import Optional, List, Set, Union, Any

# All Pune branch OIDs in the database (Company 1: 3, Company 3: 6, Company 4: 18)
PUNE_BRANCH_OIDS: Set[int] = {3, 6, 18}


def is_pune_branch(branch_oid: Optional[int]) -> bool:
    """Check if the given branch_oid is any Pune branch."""
    if branch_oid is None:
        return False
    try:
        return int(branch_oid) in PUNE_BRANCH_OIDS
    except (ValueError, TypeError):
        return False


def expand_pune_branch_oids(branch_oids: Optional[Union[int, List[Any], Set[Any]]]) -> Optional[List[int]]:
    """If branch_oids is None, returns None.
    If it contains or is any Pune branch (3, 6, 18), expands to include all Pune branches.
    Returns sorted list of unique branch OIDs.
    Handles nested iterables and single ints gracefully.
    """
    if branch_oids is None:
        return None

    flat: Set[int] = set()

    def _flatten(item: Any):
        if item is None:
            return
        if isinstance(item, (list, tuple, set)):
            for sub in item:
                _flatten(sub)
        else:
            try:
                flat.add(int(item))
            except (ValueError, TypeError):
                pass

    _flatten(branch_oids)

    if flat.intersection(PUNE_BRANCH_OIDS):
        flat.update(PUNE_BRANCH_OIDS)

    return sorted(list(flat))
