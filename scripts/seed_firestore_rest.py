"""Seed 52 water purifier products into Firestore using the pure-HTTPS REST API.

No gRPC / cygrpc DLL required (works cleanly when Windows Application Control blocks grpcio).

Usage:
  ..\\.venv\\Scripts\\python.exe seed_firestore_rest.py --key serviceAccountKey.json --seed-samples
"""

import argparse
import json
from datetime import datetime, timezone
from pathlib import Path

import requests
from google.auth.transport.requests import Request
from google.oauth2 import service_account


def to_firestore_value(value):
    if value is None:
        return {"nullValue": None}
    if isinstance(value, bool):
        return {"booleanValue": value}
    if isinstance(value, int):
        return {"integerValue": str(value)}
    if isinstance(value, float):
        return {"doubleValue": value}
    if isinstance(value, str):
        return {"stringValue": value}
    if isinstance(value, list):
        return {"arrayValue": {"values": [to_firestore_value(v) for v in value]}}
    if isinstance(value, dict):
        return {"mapValue": {"fields": {k: to_firestore_value(v) for k, v in value.items()}}}
    return {"stringValue": str(value)}


def to_firestore_doc(data: dict) -> dict:
    return {"fields": {k: to_firestore_value(v) for k, v in data.items()}}


def upsert_document(session: requests.Session, base_url: str, collection: str, doc_id: str, data: dict) -> None:
    url = f"{base_url}/{collection}/{doc_id}"
    resp = session.patch(url, json=to_firestore_doc(data), timeout=20)
    if resp.status_code not in (200, 201):
        raise RuntimeError(f"Failed {collection}/{doc_id} ({resp.status_code}): {resp.text[:300]}")


def main() -> None:
    parser = argparse.ArgumentParser(description="Seed Firestore over HTTPS REST (no gRPC).")
    parser.add_argument("--file", default="products_seed.json")
    parser.add_argument("--key", default="serviceAccountKey.json")
    parser.add_argument("--seed-samples", action="store_true")
    parser.add_argument("--dry-run", action="store_true")
    args = parser.parse_args()

    products = json.loads(Path(args.file).read_text(encoding="utf-8"))
    print(f"Loaded {len(products)} products from {args.file}")

    if args.dry_run:
        sample = to_firestore_doc(products[0])
        assert "fields" in sample and "retailPrice" in sample["fields"]
        print("Dry run passed (REST payload verified).")
        return

    key_data = json.loads(Path(args.key).read_text(encoding="utf-8"))
    project_id = key_data["project_id"]

    creds = service_account.Credentials.from_service_account_info(
        key_data,
        scopes=["https://www.googleapis.com/auth/datastore"],
    )
    creds.refresh(Request())

    session = requests.Session()
    session.headers.update({"Authorization": f"Bearer {creds.token}"})
    base_url = f"https://firestore.googleapis.com/v1/projects/{project_id}/databases/(default)/documents"
    now_iso = datetime.now(timezone.utc).isoformat()

    for i, product in enumerate(products, 1):
        payload = {**product, "createdAt": now_iso, "updatedAt": now_iso}
        upsert_document(session, base_url, "products", product["id"], payload)
        if i % 10 == 0 or i == len(products):
            print(f"  Uploaded {i}/{len(products)} products...")

    print(f"Uploaded {len(products)} products to Firestore collection 'products'.")

    if args.seed_samples:
        sample_bookings = [
            {
                "id": "srv-demo-001",
                "customerName": "Rohan Kumar",
                "phone": "+91 98765 00001",
                "serviceType": "RO Filter Replacement",
                "address": "Saidapet, Chennai",
                "preferredDate": "2026-12-20",
                "status": "Open",
                "notes": "Annual membrane + sediment filter checkup.",
                "createdAt": now_iso,
            },
            {
                "id": "srv-demo-002",
                "customerName": "Meera Nair",
                "phone": "+91 98765 00002",
                "serviceType": "New Installation",
                "address": "Guindy, Chennai",
                "preferredDate": "2026-12-21",
                "status": "Assigned",
                "notes": "Wall-mount bracket ready in kitchen.",
                "createdAt": now_iso,
            },
        ]
        for booking in sample_bookings:
            upsert_document(session, base_url, "service_bookings", booking["id"], booking)
        print(f"Uploaded {len(sample_bookings)} sample service bookings.")


if __name__ == "__main__":
    main()