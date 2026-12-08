"""Validate PDF objects in a resource-limited subprocess; never extract candidate content."""

import logging
import resource
import sys


def validate(path: str) -> None:
    resource.setrlimit(resource.RLIMIT_AS, (384 * 1024 * 1024, 384 * 1024 * 1024))
    resource.setrlimit(resource.RLIMIT_CPU, (4, 4))
    resource.setrlimit(resource.RLIMIT_FSIZE, (0, 0))
    logging.disable(logging.CRITICAL)
    from pypdf import PdfReader
    from pypdf.generic import ArrayObject, DictionaryObject, IndirectObject, StreamObject

    reader = PdfReader(path, strict=True, xref_stream_maximum_entries=20000)
    if reader.is_encrypted or not 1 <= len(reader.pages) <= 100:
        raise ValueError("unsupported_pdf")
    forbidden = {
        "/JS",
        "/JavaScript",
        "/Launch",
        "/AA",
        "/OpenAction",
        "/AcroForm",
        "/XFA",
        "/EmbeddedFiles",
        "/EmbeddedFile",
        "/Filespec",
        "/RichMedia",
        "/RichMediaContent",
        "/GoToR",
        "/GoToE",
        "/SubmitForm",
        "/ImportData",
        "/Movie",
        "/Sound",
        "/Rendition",
        "/3D",
    }
    visited = set()
    count = 0
    decoded = 0

    def walk(obj, depth=0):
        nonlocal count, decoded
        if depth > 80:
            raise ValueError("complex_pdf")
        if isinstance(obj, IndirectObject):
            reference = (obj.idnum, obj.generation)
            if reference in visited:
                return
            visited.add(reference)
            obj = obj.get_object()
        count += 1
        if count > 100000:
            raise ValueError("complex_pdf")
        if isinstance(obj, DictionaryObject):
            if "/URI" in obj:
                uri = str(obj["/URI"]).strip()
                if not uri.lower().startswith(("https://", "http://", "mailto:", "tel:")) or any(
                    ord(char) < 32 for char in uri
                ):
                    raise ValueError("unsafe_pdf_link")
            if (
                any(str(key) in forbidden for key in obj)
                or str(obj.get("/S", "")) in forbidden
                or str(obj.get("/Type", "")) in forbidden
                or str(obj.get("/Subtype", "")) in forbidden
            ):
                raise ValueError("active_pdf")
            if isinstance(obj, StreamObject):
                content = obj.get_data()
                decoded += len(content)
                if len(content) > 8 * 1024 * 1024 or decoded > 20 * 1024 * 1024:
                    raise ValueError("complex_pdf")
            for value in obj.values():
                walk(value, depth + 1)
        elif isinstance(obj, ArrayObject):
            for value in obj:
                walk(value, depth + 1)

    references = {
        (number, generation)
        for generation, entries in reader.xref.items()
        if generation != 65535
        for number in entries
        if number
    }
    references.update((number, 0) for number in reader.xref_objStm)
    if len(references) > 20000:
        raise ValueError("complex_pdf")
    walk(reader.trailer)
    for number, generation in references:
        walk(IndirectObject(number, generation, reader))


if __name__ == "__main__":
    try:
        validate(sys.argv[1])
    except Exception:
        sys.exit(1)
