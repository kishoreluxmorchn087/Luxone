from types import SimpleNamespace
from unittest.mock import patch

from django.contrib.auth import get_user_model
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APITestCase

from contacts.models import Contact
from deals.models import Deal, DealStage
from integrations.models import EmailProviderIntegration, SyncedEmailMessage
from inventory.models import Invoice, Quote, SalesOrder
from notes.models import CRMRecordLink
from support.models import SupportCase

from .models import Account


class AccountRelatedModuleFlagsTests(APITestCase):
    def setUp(self):
        self.user = get_user_model().objects.create_user(
            email="account-related-modules@example.com",
            password="test-password",
            is_active=True,
            is_admin=True,
        )
        self.client.force_authenticate(self.user)
        self.account_with_records = Account.objects.create(
            account_name="Account with related records",
            account_owner=self.user,
        )
        self.account_without_records = Account.objects.create(
            account_name="Account without related records",
            account_owner=self.user,
        )

    def test_account_list_reports_related_module_records(self):
        Contact.objects.create(
            first_name="Related",
            last_name="Contact",
            account=self.account_with_records,
        )
        stage = DealStage.objects.create(stage_name="Related module test stage")
        Deal.objects.create(
            deal_name="Related deal",
            account=self.account_with_records,
            stage=stage,
        )
        SupportCase.objects.create(
            subject="Related case",
            account=self.account_with_records,
        )
        provider = EmailProviderIntegration.objects.create(
            provider_type=EmailProviderIntegration.ProviderType.GMAIL,
            protocol_type=EmailProviderIntegration.ProtocolType.IMAP,
            email_address="related@example.com",
        )
        SyncedEmailMessage.objects.create(
            provider_integration=provider,
            external_message_id="related-email",
            subject="Related email",
            from_email="sender@example.com",
            direction=SyncedEmailMessage.Direction.INCOMING,
            status=SyncedEmailMessage.Status.RECEIVED,
            received_at=timezone.now(),
            account=self.account_with_records,
        )
        Quote.objects.create(subject="Related quote", account=self.account_with_records)
        SalesOrder.objects.create(
            subject="Related sales order",
            account=self.account_with_records,
        )
        Invoice.objects.create(subject="Related invoice", account=self.account_with_records)

        response = self.client.get("/api/accounts/")

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        results = response.data.get("results", response.data)
        accounts = {row["id"]: row for row in results}
        self.assertEqual(
            {
                key: accounts[self.account_with_records.pk][key]
                for key in (
                    "has_contacts",
                    "has_deals",
                    "has_cases",
                    "has_emails",
                    "has_invoices",
                    "has_quotes",
                    "has_sales_orders",
                )
            },
            {
                "has_contacts": True,
                "has_deals": True,
                "has_cases": True,
                "has_emails": True,
                "has_invoices": True,
                "has_quotes": True,
                "has_sales_orders": True,
            },
        )
        self.assertEqual(
            {
                key: accounts[self.account_without_records.pk][key]
                for key in (
                    "has_contacts",
                    "has_deals",
                    "has_cases",
                    "has_emails",
                    "has_invoices",
                    "has_quotes",
                    "has_sales_orders",
                )
            },
            {
                "has_contacts": False,
                "has_deals": False,
                "has_cases": False,
                "has_emails": False,
                "has_invoices": False,
                "has_quotes": False,
                "has_sales_orders": False,
            },
        )

    @patch(
        "accounts.views.create_outgoing_crm_email",
        side_effect=ValueError("This provider is missing live sending credentials."),
    )
    @patch("accounts.views.get_user_default_email_provider")
    def test_account_send_email_returns_vendor_style_smtp_error(self, get_provider, _send_email):
        get_provider.return_value = SimpleNamespace(display_name="LuxOne CRM")

        response = self.client.post(
            f"/api/accounts/{self.account_without_records.pk}/send-email/",
            {
                "to_email": "recipient@example.com",
                "subject": "Account update",
                "body": "Checking in.",
            },
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(
            response.data["detail"],
            "The configured email provider is missing live sending credentials. "
            "Add its SMTP/app-password credentials in Email Integrations, then try again.",
        )

    def test_account_links_endpoint_creates_and_lists_links(self):
        create_response = self.client.post(
            f"/api/accounts/{self.account_without_records.pk}/links",
            {"label": "Account website", "url": "https://example.com/account"},
            format="json",
        )

        self.assertEqual(create_response.status_code, status.HTTP_201_CREATED)
        self.assertTrue(
            CRMRecordLink.objects.filter(
                account=self.account_without_records,
                created_by=self.user,
                url="https://example.com/account",
            ).exists()
        )

        list_response = self.client.get(
            f"/api/accounts/{self.account_without_records.pk}/links"
        )
        self.assertEqual(list_response.status_code, status.HTTP_200_OK)
        self.assertEqual(list_response.data[0]["label"], "Account website")
