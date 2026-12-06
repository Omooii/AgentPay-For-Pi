import time
import unittest

from server import SEEN_NONCES, check_invoice


class InvoiceCheckTests(unittest.TestCase):
    def setUp(self):
        SEEN_NONCES.clear()

    def payload(self, **changes):
        data = {
            "merchant": "Warung Contoh",
            "amount": "1",
            "limit": "2",
            "expires_at": time.time() + 300,
            "nonce": "nonce-1",
        }
        data.update(changes)
        return data

    def test_valid_invoice(self):
        status, result = check_invoice(self.payload())
        self.assertEqual(status, 200)
        self.assertTrue(result["approved"])

    def test_over_limit_blocked(self):
        _, result = check_invoice(self.payload(amount="3"))
        self.assertFalse(result["approved"])

    def test_expired_blocked(self):
        _, result = check_invoice(self.payload(expires_at=time.time() - 1))
        self.assertFalse(result["approved"])

    def test_replay_blocked(self):
        check_invoice(self.payload())
        _, result = check_invoice(self.payload())
        self.assertFalse(result["approved"])


if __name__ == "__main__":
    unittest.main()
