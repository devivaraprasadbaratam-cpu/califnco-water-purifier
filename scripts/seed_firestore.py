"""Seed 52 water purifier products (+ optional sample bookings) into Firebase Firestore.

Setup:
  pip install firebase-admin
  Download your service account key from Firebase Console -> Project Settings ->
  Service accounts -> Generate new private key, and save as serviceAccountKey.json
  (NEVER commit serviceAccountKey.json to GitHub!).

Usage:
  python seed_firestore.py --dry-run
  python seed_firestore.py --key serviceAccountKey.json --seed-samples
"""

import argparse
import json
from datetime import datetime, timezone
from pathlib import Path


def main() -> None:
    parser = argparse.ArgumentParser(description="Batch-seed AquaPure products into Firestore.")
    parser.add_argument(
        "--file",
        default="products_seed.json",
        help="Path to products_seed.json (default: products_seed.json)",
    )
    parser.add_argument(
        "--key",
        default="serviceAccountKey.json",
        help="Path to Firebase service account JSON key",
    )
    parser.add_argument(
        "--dry-run",
        action="store_true",
        help="Validate JSON and print counts without writing to Firestore",
    )
    parser.add_argument(
        "--seed-samples",
        action="store_true",
        help="Also seed 2 sample service bookings so the Admin Desk isn't empty",
    )
    args = parser.parse_args()

    seed_path = Path(args.file)
    if not seed_path.exists():
        raise FileNotFoundError(f"Seed file not found: {seed_path}")

    products = json.loads(seed_path.read_text(encoding="utf-8"))
    print(f"Loaded {len(products)} products from {seed_path}")

    if args.dry_run:
        categories: dict[str, int] = {}
        for p in products:
            assert p["wholesalePrice"] < p["retailPrice"], f"Invalid pricing on {p['sku']}"
            categories[p["category"]] = categories.get(p["category"], 0) + 1
        print("Category breakdown:", categories)
        print("Dry run passed — ready to upload to Firestore.")
        return

    import firebase_admin
    from firebase_admin import credentials, firestore

    cred = credentials.Certificate(args.key)
    if not firebase_admin._apps:
        firebase_admin.initialize_app(cred)
    db = firestore.client()

    # Firestore batch limit is 500 writes; 52 fits cleanly in one batch.
    batch = db.batch()
    now_iso = datetime.now(timezone.utc).isoformat()

    for product in products:
        doc_ref = db.collection("products").document(product["id"])
        batch.set(
            doc_ref,
            {
                **product,
                "createdAt": now_iso,
                "updatedAt": now_iso,
            },
            merge=True,
        )

    batch.commit()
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
        s_batch = db.batch()
        for booking in sample_bookings:
            s_batch.set(db.collection("service_bookings").document(booking["id"]), booking, merge=True)
        s_batch.commit()
        print(f"Uploaded {len(sample_bookings)} sample service bookings.")


if __name__ == "__main__":
    main()