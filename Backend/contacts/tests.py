from django.contrib.auth import get_user_model
from rest_framework import status
from rest_framework.test import APITestCase

from notes.models import CRMRecordLink

from .models import Contact


class ContactLinksTests(APITestCase):
    def setUp(self):
        self.user = get_user_model().objects.create_user(
            email="contact-links@example.com",
            password="StrongPass123",
            is_active=True,
            is_admin=True,
        )
        self.client.force_authenticate(self.user)
        self.contact = Contact.objects.create(
            first_name="Link",
            last_name="Contact",
            contact_owner=self.user,
        )

    def test_contact_links_endpoint_creates_and_lists_links(self):
        create_response = self.client.post(
            f"/api/contacts/{self.contact.pk}/links",
            {"label": "Reference", "url": "https://example.com/reference"},
            format="json",
        )

        self.assertEqual(create_response.status_code, status.HTTP_201_CREATED)
        self.assertTrue(
            CRMRecordLink.objects.filter(
                contact=self.contact,
                created_by=self.user,
                url="https://example.com/reference",
            ).exists()
        )

        list_response = self.client.get(f"/api/contacts/{self.contact.pk}/links")
        self.assertEqual(list_response.status_code, status.HTTP_200_OK)
        self.assertEqual(len(list_response.data), 1)
        self.assertEqual(list_response.data[0]["label"], "Reference")
