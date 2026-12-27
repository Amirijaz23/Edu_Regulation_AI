import logging
import re
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from django.db import close_old_connections

from .models import KnowledgeDocument
from .rag import chroma_collection, embedding_model

logger = logging.getLogger(__name__)
indexing_executor = ThreadPoolExecutor(max_workers=1, thread_name_prefix="edureg-index")
MAX_CHUNK_CHARACTERS = 1800
CHUNKING_STRATEGY = (
    "paragraph-aware; oversized paragraphs split near word boundaries with a hard "
    "1800-character maximum"
)


def _chunk_text(text):
    paragraphs = [part.strip() for part in re.split(r"\n\s*\n", text) if part.strip()]
    chunks = []
    current = ""

    for paragraph in paragraphs:
        while len(paragraph) > MAX_CHUNK_CHARACTERS:
            split_at = paragraph.rfind(" ", 0, MAX_CHUNK_CHARACTERS)
            if split_at < MAX_CHUNK_CHARACTERS // 2:
                split_at = MAX_CHUNK_CHARACTERS
            piece, paragraph = paragraph[:split_at].strip(), paragraph[split_at:].strip()
            if piece:
                if current:
                    chunks.append(current)
                    current = ""
                chunks.append(piece)

        if current and len(current) + len(paragraph) + 2 > MAX_CHUNK_CHARACTERS:
            chunks.append(current)
            current = ""
        current = f"{current}\n\n{paragraph}" if current else paragraph

    if current:
        chunks.append(current)
    return chunks


def _chunk_heading(text, fallback):
    for line in text.splitlines():
        match = re.match(r"^\s{0,3}#{1,6}\s+(.+?)\s*#*\s*$", line)
        if match:
            return match.group(1).strip()
    return fallback


def _read_document(document):
    if document.content.strip():
        return document.content
    suffix = Path(document.file.name).suffix.lower()
    if suffix in {".md", ".markdown", ".txt"}:
        with document.file.open("rb") as source_file:
            return source_file.read().decode("utf-8-sig")
    if suffix == ".pdf":
        from pypdf import PdfReader

        with document.file.open("rb") as source_file:
            return "\n\n".join(page.extract_text() or "" for page in PdfReader(source_file).pages)
    raise ValueError("Only Markdown, text, and PDF files can be indexed.")


def _index_document(document_id):
    close_old_connections()
    try:
        document = KnowledgeDocument.objects.get(pk=document_id)
        document.indexing_status = KnowledgeDocument.IndexingStatus.PROCESSING
        document.indexing_error = ""
        document.save(update_fields=("indexing_status", "indexing_error"))
        collection = chroma_collection()
        collection.delete(where={"document_id": str(document_id)})

        text = _read_document(document).strip()
        chunks = _chunk_text(text)
        if not chunks:
            raise ValueError("No readable text was found in this document.")

        model = embedding_model()
        embeddings = model.encode(
            chunks,
            batch_size=32,
            normalize_embeddings=True,
        ).tolist()
        if not KnowledgeDocument.objects.filter(pk=document_id).exists():
            return

        source_name = document.source or (
            Path(document.file.name).name if document.file else document.title
        )
        uploaded_by = document.uploaded_by.get_username() if document.uploaded_by else "Unknown"
        collection.upsert(
            ids=[f"knowledge-{document_id}-{index}" for index in range(len(chunks))],
            documents=chunks,
            embeddings=embeddings,
            metadatas=[
                {
                    "council": document.category,
                    "source_file": source_name,
                    "title": document.title,
                    "heading": _chunk_heading(chunks[index], document.title),
                    "document_id": str(document_id),
                    "chunk_index": index,
                    "chunk_count": len(chunks),
                    "chunk_characters": len(chunks[index]),
                    "chunking_strategy": CHUNKING_STRATEGY,
                    "uploaded_by": uploaded_by,
                }
                for index in range(len(chunks))
            ],
        )

        document.refresh_from_db()
        document.file.delete(save=False)
        document.indexed_chunks = len(chunks)
        document.indexing_status = KnowledgeDocument.IndexingStatus.INDEXED
        document.indexing_error = ""
        document.save(
            update_fields=(
                "file",
                "indexed_chunks",
                "indexing_status",
                "indexing_error",
            )
        )
    except Exception as error:
        logger.exception("Could not index knowledge document %s", document_id)
        try:
            document = KnowledgeDocument.objects.get(pk=document_id)
            document.indexing_status = KnowledgeDocument.IndexingStatus.FAILED
            document.indexing_error = str(error)[:2000]
            document.save(update_fields=("indexing_status", "indexing_error"))
        except KnowledgeDocument.DoesNotExist:
            pass
    finally:
        close_old_connections()


def enqueue_document(document_id):
    return indexing_executor.submit(_index_document, document_id)


def remove_document_vectors(document_id):
    chroma_collection().delete(where={"document_id": str(document_id)})
