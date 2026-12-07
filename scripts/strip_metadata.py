"""Remove hidden data (GPS location, phone model, time) from the test photos.

    python scripts/strip_metadata.py          clean the photos in tests/
    python scripts/strip_metadata.py --check  fail if any photo still has some
"""
import pathlib
import sys

PNG_SIGNATURE = b"\x89PNG\r\n\x1a\n"
PNG_DROP = {b"eXIf", b"tEXt", b"zTXt", b"iTXt", b"tIME"}
JPEG_DROP = {0xE1, 0xED, 0xFE}  # EXIF/XMP, IPTC, comments


def clean_jpeg(data):
    if data[:2] != b"\xff\xd8":
        raise ValueError("not a JPEG")
    out = bytearray(data[:2])
    i = 2
    while i + 1 < len(data):
        if data[i] != 0xFF:
            raise ValueError("damaged JPEG")
        marker = data[i + 1]
        if marker == 0xFF:  # padding
            i += 1
            continue
        if marker == 0xD9:  # end of image; anything after it is dropped
            return bytes(out + b"\xff\xd9")
        end = i + 2 + int.from_bytes(data[i + 2:i + 4], "big")
        if marker == 0xDA:  # compressed pixels run until the next real marker
            while end + 1 < len(data) and not (
                data[end] == 0xFF and data[end + 1] != 0 and not 0xD0 <= data[end + 1] <= 0xD7
            ):
                end += 1
        if marker not in JPEG_DROP:
            out += data[i:end]
        i = end
    raise ValueError("JPEG has no end marker")


def clean_png(data):
    if data[:8] != PNG_SIGNATURE:
        raise ValueError("not a PNG")
    out = bytearray(PNG_SIGNATURE)
    i = 8
    while i + 8 <= len(data):
        end = i + 12 + int.from_bytes(data[i:i + 4], "big")
        kind = data[i + 4:i + 8]
        if kind not in PNG_DROP:
            out += data[i:end]
        if kind == b"IEND":
            return bytes(out)
        i = end
    raise ValueError("PNG has no end chunk")


def main():
    check = "--check" in sys.argv
    tests = pathlib.Path(__file__).resolve().parent.parent / "tests"
    cleaners = {".jpg": clean_jpeg, ".jpeg": clean_jpeg, ".png": clean_png}
    other_images = {".heic", ".heif", ".webp", ".gif", ".tif", ".tiff", ".dng", ".mov", ".mp4"}
    problems = 0
    for path in sorted(tests.rglob("*")):
        suffix = path.suffix.lower()
        if suffix in other_images:
            print(f"{path.name}: convert to JPG or PNG, or remove it")
            problems += 1
            continue
        if suffix not in cleaners:
            continue
        data = path.read_bytes()
        try:
            cleaned = cleaners[suffix](data)
        except ValueError as error:
            print(f"{path.name}: {error}")
            problems += 1
            continue
        if cleaned != data:
            if check:
                print(f"{path.name}: has hidden data. Run: python scripts/strip_metadata.py")
                problems += 1
            else:
                path.write_bytes(cleaned)
                print(f"{path.name}: cleaned")
    sys.exit(1 if problems else 0)


if __name__ == "__main__":
    main()
