"""French and English texts of the DOELYS emails.

The wording comes from the V1 designs approved by the owner (see docs/contenus.md). Texts marked
"Proposed" were added for cases the designs do not show; they await approval. `{position}` is
replaced by the published offer title, in bold in the HTML version.
"""

GREETING = {"fr": ("Bonjour {name},", "Bonjour,"), "en": ("Hello {name},", "Hello,")}
CLOSING = {"fr": "Bien cordialement,", "en": "Kind regards,"}
TEAMS = {
    "contact": {"fr": "L’équipe DOELYS", "en": "The DOELYS team"},
    "recruitment": {"fr": "L’équipe recrutement", "en": "Recruitment team"},
}

# Family A: correspondence.
CONTACT_ACKNOWLEDGEMENT = {
    "fr": {
        "subject": "Votre demande",
        "preheader": "Nous avons bien reçu votre message.",
        "paragraphs": (
            "Merci de nous avoir contactés. Nous avons bien reçu votre message.",
            "Notre équipe prendra connaissance de votre demande et reviendra vers vous par e-mail.",
        ),
    },
    "en": {
        "subject": "Your enquiry",
        "preheader": "We have received your message.",
        "paragraphs": (
            "Thank you for contacting DOELYS. We have received your message.",
            "Our team will review your enquiry and get back to you by email.",
        ),
    },
}

# For each recruitment letter: the paragraphs for an offer, then for an unsolicited application.
APPLICATION_ACKNOWLEDGEMENT = {
    "fr": {
        "subject": "Votre candidature",
        "preheader": "Nous avons bien reçu votre candidature.",
        "offer": (
            "Nous avons bien reçu votre candidature pour le poste de {position} et vous "
            "remercions de votre intérêt pour DOELYS.",
            "Notre équipe de recrutement examinera votre dossier et vous contactera si votre "
            "profil correspond aux besoins du poste.",
        ),
        # Proposed.
        "spontaneous": (
            "Nous avons bien reçu votre candidature spontanée et vous remercions de votre "
            "intérêt pour DOELYS.",
            "Notre équipe de recrutement examinera votre dossier et vous contactera si votre "
            "profil correspond à nos besoins.",
        ),
    },
    "en": {
        "subject": "Your application",
        "preheader": "We have received your application.",
        "offer": (
            "Thank you for your interest in DOELYS. We have received your application for the "
            "{position} position.",
            "Our recruitment team will review your application and contact you if your profile "
            "matches the requirements of the role.",
        ),
        # Proposed.
        "spontaneous": (
            "Thank you for your interest in DOELYS. We have received your unsolicited application.",
            "Our recruitment team will review your application and contact you if your profile "
            "matches our needs.",
        ),
    },
}

INTERVIEW_INVITATION = {
    "fr": {
        "subject": "Suite à votre candidature",
        "preheader": "Nous souhaitons échanger avec vous au sujet de votre candidature.",
        "offer": (
            "Après examen de votre candidature pour le poste de {position}, nous souhaitons "
            "vous proposer un entretien.",
            "Pour convenir d’un créneau, nous vous invitons à nous communiquer vos "
            "disponibilités en répondant à ce message.",
        ),
        # Proposed.
        "spontaneous": (
            "Après examen de votre candidature spontanée, nous souhaitons vous proposer un "
            "entretien.",
            "Pour convenir d’un créneau, nous vous invitons à nous communiquer vos "
            "disponibilités en répondant à ce message.",
        ),
    },
    "en": {
        "subject": "Next steps in your application",
        "preheader": "We would like to discuss your application with you.",
        "offer": (
            "After reviewing your application for the {position} position, we would like to "
            "invite you to an interview.",
            "Please reply to this email with your availability so that we can arrange a "
            "suitable time.",
        ),
        # Proposed.
        "spontaneous": (
            "After reviewing your unsolicited application, we would like to invite you to an "
            "interview.",
            "Please reply to this email with your availability so that we can arrange a "
            "suitable time.",
        ),
    },
}

APPLICATION_REJECTION = {
    "fr": {
        "subject": "Suite à votre candidature",
        "preheader": "Nous avons examiné votre candidature.",
        "offer": (
            "Nous vous remercions de l’intérêt que vous portez à DOELYS et du temps consacré à "
            "votre candidature pour le poste de {position}.",
            "Après examen de votre dossier, nous ne donnerons pas suite à votre candidature. "
            "Nous vous souhaitons une pleine réussite dans la poursuite de vos démarches "
            "professionnelles.",
        ),
        # Proposed.
        "spontaneous": (
            "Nous vous remercions de l’intérêt que vous portez à DOELYS et du temps consacré à "
            "votre candidature spontanée.",
            "Après examen de votre dossier, nous ne donnerons pas suite à votre candidature. "
            "Nous vous souhaitons une pleine réussite dans la poursuite de vos démarches "
            "professionnelles.",
        ),
    },
    "en": {
        "subject": "Update on your application",
        "preheader": "We have reviewed your application.",
        "offer": (
            "Thank you for your interest in DOELYS and for taking the time to apply for the "
            "{position} position.",
            "After reviewing your application, we have decided not to proceed with it. We wish "
            "you every success in your career search.",
        ),
        # Proposed.
        "spontaneous": (
            "Thank you for your interest in DOELYS and for taking the time to send us an "
            "unsolicited application.",
            "After reviewing your application, we have decided not to proceed with it. We wish "
            "you every success in your career search.",
        ),
    },
}

# Family B: internal notifications.
ADMIN_ACTION = {"fr": "Ouvrir l’administration", "en": "Open admin area"}
CONTACT_NOTIFICATION = {
    "fr": {
        "subject": "Nouvelle demande de contact",
        "preheader": "Une nouvelle demande est disponible dans l’administration.",
        "eyebrow": "Contact · Notification interne",
        "intro": "Une nouvelle demande a été enregistrée depuis le formulaire de contact du site.",
        "after": "Consultez la demande complète et répondez au contact depuis votre processus "
        "habituel.",
        "note": "Notification interne automatique. Le contenu intégral de la demande est "
        "disponible dans l’espace sécurisé.",
        "name": "Nom",
        # Proposed: the form collects neither an organisation nor a subject.
        "type": "Type",
        "received": "Reçue le",
        "kinds": {"contact": "Demande de contact", "quote": "Demande de devis"},
    },
    "en": {
        "subject": "New contact request",
        "preheader": "A new request is available in the admin area.",
        "eyebrow": "Contact · Internal notification",
        "intro": "A new request has been submitted through the website contact form.",
        "after": "Review the full request and respond through your usual workflow.",
        "note": "Automated internal notification. The full request is available in the secure "
        "admin area.",
        "name": "Name",
        # Proposed.
        "type": "Type",
        "received": "Received",
        "kinds": {"contact": "Contact request", "quote": "Quote request"},
    },
}

APPLICATION_NOTIFICATION = {
    "fr": {
        "subject": "Nouvelle candidature",
        "preheader": "Une nouvelle candidature est disponible dans l’administration.",
        "eyebrow": "Recrutement · Notification interne",
        "intro": "Une nouvelle candidature a été enregistrée sur le site.",
        "after": "Consultez le dossier dans l’espace recrutement pour poursuivre son traitement.",
        "note": "Notification interne automatique. Le CV et le dossier complet sont accessibles "
        "uniquement dans l’espace sécurisé.",
        "applicant": "Candidat",
        "position": "Poste",
        "type": "Type",
        # "spontaneous" is proposed.
        "kinds": {"offer": "Réponse à une offre", "spontaneous": "Candidature spontanée"},
    },
    "en": {
        "subject": "New application",
        "preheader": "A new application is available in the admin area.",
        "eyebrow": "Recruitment · Internal notification",
        "intro": "A new application has been submitted on the website.",
        "after": "Review the application in the recruitment area to continue processing it.",
        "note": "Automated internal notification. The CV and full application are available "
        "only in the secure admin area.",
        "applicant": "Applicant",
        "position": "Position",
        "type": "Type",
        # "spontaneous" is proposed.
        "kinds": {"offer": "Job application", "spontaneous": "Unsolicited application"},
    },
}

# Family C: subscriptions.
SUBSCRIPTION_CONFIRMATION = {
    "fr": {
        "subject": "Confirmez votre abonnement",
        "preheader": "Une dernière étape pour recevoir les publications de DOELYS.",
        "eyebrow": "Newsletter",
        "heading": "Confirmez votre abonnement.",
        "paragraphs": (
            "Vous avez demandé à recevoir les publications et actualités de DOELYS.",
            "Confirmez votre adresse e-mail pour finaliser votre inscription.",
        ),
        "action": "Confirmer mon abonnement",
        "expiry": "Ce lien est valable pendant {hours} heures.",
        "note": "Si vous n’êtes pas à l’origine de cette demande, ignorez simplement cet e-mail.",
    },
    "en": {
        "subject": "Confirm your subscription",
        "preheader": "One final step to receive updates from DOELYS.",
        "eyebrow": "Newsletter",
        "heading": "Confirm your subscription.",
        "paragraphs": (
            "You requested to receive publications and updates from DOELYS.",
            "Confirm your email address to complete your subscription.",
        ),
        "action": "Confirm my subscription",
        "expiry": "This link is valid for {hours} hours.",
        "note": "If you did not request this, simply ignore this email.",
    },
}

UNSUBSCRIPTION_CONFIRMATION = {
    "fr": {
        "subject": "Désabonnement confirmé",
        "preheader": "Votre désabonnement a bien été pris en compte.",
        "eyebrow": "Newsletter",
        "heading": "Votre désabonnement est confirmé.",
        "paragraphs": (
            "Vous ne recevrez plus notre newsletter.",
            "Merci de l’intérêt que vous avez porté aux publications de DOELYS.",
        ),
        "note": "Vous pouvez toujours consulter nos publications sur notre site.",
    },
    "en": {
        "subject": "Unsubscription confirmed",
        "preheader": "Your unsubscription has been processed.",
        "eyebrow": "Newsletter",
        "heading": "You have been unsubscribed.",
        "paragraphs": (
            "You will no longer receive our newsletter.",
            "Thank you for your interest in DOELYS publications.",
        ),
        "note": "You can still read our publications on our website.",
    },
}

# Family D: editorial newsletter.
NEWSLETTER = {
    "fr": {
        "more": "Toutes nos publications",
        "reason": "Vous recevez cette newsletter parce que vous avez confirmé votre abonnement "
        "aux publications de DOELYS.",
        "privacy": "Confidentialité",
        "unsubscribe": "Se désabonner",
        # Proposed: test sends carry no working unsubscription link.
        "test": "Envoi de test : le lien de désabonnement de cet e-mail est inactif.",
    },
    "en": {
        "more": "All our publications",
        "reason": "You are receiving this newsletter because you confirmed your subscription to "
        "DOELYS publications.",
        "privacy": "Privacy",
        "unsubscribe": "Unsubscribe",
        # Proposed.
        "test": "Test send: the unsubscribe link of this email is inactive.",
    },
}

# Public pages linked from the emails, as published by the frontend.
PATHS = {
    "fr": {"privacy": "/fr/confidentialite", "publications": "/fr/publications"},
    "en": {"privacy": "/en/privacy-policy", "publications": "/en/publications"},
}
MONTHS = {
    "fr": (
        "janvier",
        "février",
        "mars",
        "avril",
        "mai",
        "juin",
        "juillet",
        "août",
        "septembre",
        "octobre",
        "novembre",
        "décembre",
    ),
    "en": (
        "January",
        "February",
        "March",
        "April",
        "May",
        "June",
        "July",
        "August",
        "September",
        "October",
        "November",
        "December",
    ),
}
DATE_FORMATS = {"fr": "{day} {month} {year} à {time}", "en": "{day} {month} {year} at {time}"}
