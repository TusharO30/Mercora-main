#!/usr/bin/env python3
"""YAML loader that REJECTS duplicate mapping keys (as Spring Boot's does). PyYAML silently keeps the last one."""
import sys,yaml
from yaml.constructor import ConstructorError
class Strict(yaml.SafeLoader): pass
def construct_mapping(loader,node,deep=False):
    seen=set()
    for k,_ in node.value:
        key=loader.construct_object(k,deep=True)
        if key in seen:
            raise ConstructorError(None,None,f"DUPLICATE KEY '{key}'",k.start_mark)
        seen.add(key)
    return yaml.SafeLoader.construct_mapping(loader,node,deep)
Strict.add_constructor(yaml.resolver.BaseResolver.DEFAULT_MAPPING_TAG,construct_mapping)
bad=0
for f in sys.argv[1:]:
    try: list(yaml.load_all(open(f),Loader=Strict))
    except yaml.YAMLError as e:
        bad+=1; print(f"{f}: {str(e).splitlines()[-2:] if False else str(e).replace(chr(10),' | ')[:200]}")
print("strict yaml check:", "OK" if not bad else f"{bad} file(s) with duplicate keys", f"({len(sys.argv)-1} files)")
sys.exit(1 if bad else 0)
