export interface paths {
    "/health": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: {
            parameters: {
                query?: never;
                header?: never;
                path?: never;
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            /** @constant */
                            status: "ok";
                        };
                    };
                };
            };
        };
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/me": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["account.show"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch: operations["account.update"];
        trace?: never;
    };
    "/me/deactivate": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: operations["account.deactivate"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/devices": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: operations["account.device"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/devices/{device}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post?: never;
        delete: operations["account.destroyDevice"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/admin/accounts": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["accountOversight.index"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/admin/accounts/counts": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** How many accounts each filter holds, for the filter tags. `cod_overdue.amount` is everything overdue */
        get: operations["accountOversight.counts"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/admin/accounts/export": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** The same rows as the list (same role, filter, search and sort; `ids` narrows it to picked rows), as a styled Excel download */
        get: operations["accountOversight.export"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/admin/accounts/{account}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["accountOversight.show"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        /** Corrects a shopper's name or mobile number. The shopper is emailed that their profile changed */
        patch: operations["accountOversight.update"];
        trace?: never;
    };
    "/admin/accounts/{account}/deactivate": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: operations["accountOversight.deactivate"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/admin/accounts/{account}/reactivate": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: operations["accountOversight.reactivate"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/admin/auth/login": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: operations["adminAuth.login"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/admin/auth/verify-otp": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: operations["adminAuth.verifyOtp"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/admin/auth/logout": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: operations["adminAuth.logout"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/admin/me": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["adminAuth.me"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/admin/alerts": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["admin.alert"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/admin/analytics/overview": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["analytics.overview"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/admin/analytics/bookings": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Bookings made in the range under the filter bar, against the same-length range just before.
         *     `funnel` counts where those bookings stand now; `by_area` is keyed by the scope's child PSGC
         *     codes (store ids at barangay level). With no filters the first five fields match the Overview's
         */
        get: operations["analytics.bookings"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/admin/analytics/stores": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * `capacity` and the status counts cover stores created in the range; `network_capacity`,
         *     `near_full_stores` and `busiest` cover every listed store as it is now (busiest by bookings made in the range)
         */
        get: operations["analytics.stores"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/admin/analytics/money": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Four kinds of money, never added together: credit sales (what stores paid AbotSari for parcel
         *     credits, by confirmation; only the place and store-status filters apply), store fees (what stores
         *     earned on paid, completed bookings, by completion), COD paid to couriers (passing through, by
         *     payment), and Deferred COD still owed to stores (as of now, whatever the range)
         */
        get: operations["analytics.money"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/admin/analytics/regions": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Every region, with approved stores placed in it and the bookings those stores took in the range */
        get: operations["analytics.regions"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/admin/analytics/areas": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * The Explore map: the scope, its children (every PSGC child, zero-filled) with their stores and the
         *     distinct Online Shoppers who booked there, and at barangay level its stores with their pins.
         *     `stores` counts every store in the place; `matching_stores` only those matching the store filter
         */
        get: operations["analytics.areas"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/admin/analytics/space": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Parcel space across the matching listed stores as it is now (the range does not apply), and stores by stage */
        get: operations["analytics.space"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/admin/analytics/ratings": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Ratings left in the range. `average` counts only ratings shoppers can see; `low` is 1 and 2 stars, hidden ones included */
        get: operations["analytics.ratings"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/admin/analytics/findings": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Up to five findings, most important first: near_full, unanswered_on_demand, shoppers_outgrowing_stores,
         *     fastest_growing_type, low_credit. Only the figures; the console words them
         */
        get: operations["analytics.findings"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/admin/analytics/places": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Places for the Location picker: a name search, or a place's children (the regions with no place), each with its stores on the network */
        get: operations["analytics.places"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/admin/analytics/export": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** The whole view's tables under the filter bar as an Excel workbook; money sheets are never added together */
        get: operations["analytics.export"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/admin/attention": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["admin.attention"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/auth/shoppers/register": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: operations["auth.registerShopper"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/auth/store-owners/register": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: operations["auth.registerStoreOwner"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/auth/login": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: operations["auth.login"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/auth/forgot-password": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: operations["auth.forgotPassword"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/auth/reset-password": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: operations["auth.resetPassword"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/auth/logout": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: operations["auth.logout"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/auth/logout-all": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: operations["auth.logoutAll"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/auth/verify-contact": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: operations["auth.verifyContact"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/auth/resend-verification": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: operations["auth.resendVerification"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/bookings": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["booking.index"];
        put?: never;
        post: operations["booking.store"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/bookings/{booking}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["booking.show"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/bookings/{booking}/cancel": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: operations["bookingCancellation"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/booking-options": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["bookingOptions"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/bookings/{booking}/parcels": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["bookingParcel"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/bookings/{booking}/payment-obligations": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["bookingPaymentObligation"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/bookings/{booking}/booking-qr": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["bookingQr"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/stores/{store}/booking-quote": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: operations["bookingQuote"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/bookings/{booking}/timeline": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["bookingTimeline"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/store-owner/bookings/{booking}/cash-confirmations": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: operations["cashConfirmation"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/bookings/{booking}/parcels/{parcel}/claim-qr": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["claimCredential.show"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/bookings/{booking}/parcels/{parcel}/claim-qr/regenerate": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: operations["claimCredential.regenerate"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/store-owner/bookings/{booking}/claim-fee": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Record a claim-settled booking's cash service fee, collected at the counter on its own */
        post: operations["claimFee"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/bookings/{booking}/parcels/{parcel}/courier-settlement": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["courierSettlement.shopperShow"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/store-owner/bookings/{booking}/parcels/{parcel}/courier-settlement": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["courierSettlement.ownerShow"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/store-owner/bookings/{booking}/parcels/{parcel}/courier-settlement/payment": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: operations["courierSettlement.payment"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/store-owner/bookings/{booking}/parcels/{parcel}/courier-settlement/refusal": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: operations["courierSettlement.refusal"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/store-owner/bookings/{booking}/parcels/{parcel}/courier-settlement/reversal": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: operations["courierSettlement.reversal"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/store-owner/bookings/{booking}/parcels/{parcel}/courier-settlement/recovery": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: operations["courierSettlement.recovery"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/admin/courier-settlements/{settlement}/events/{event}/evidence": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["courierSettlement.evidence_0.get.admin.courier.settlements.settlement.events.event.evidence"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/courier-settlements/{settlement}/events/{event}/evidence": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["courierSettlement.evidence_0.get.courier.settlements.settlement.events.event.evidence"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/credit-plans": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["credit.plans"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/store-owner/access-status": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** `credits_low` is true at or below the low-credit warning line; `credit_checkout_available` false means credits cannot be bought right now; `credit_checkout_test_mode` means checkout moves no real money */
        get: operations["credit.accessStatus"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/store-owner/credit-purchases": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["credit.purchases"];
        put?: never;
        /** Starts a top-up. Open `checkout_url` to pay; credits are added only once a check finds the payment */
        post: operations["credit.purchase"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/store-owner/credit-purchases/{purchase}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** One top-up. A waiting one is checked with PayMongo first, so a paid top-up comes back confirmed */
        get: operations["credit.show"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/store-owner/credit-purchases/{purchase}/cancel": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Closes a waiting top-up's checkout. Returns it confirmed instead if the payment already went through */
        post: operations["credit.cancel"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/store-owner/credit-ledger": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["credit.ledger"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/admin/plans": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["creditPlanManagement.index"];
        put?: never;
        post: operations["creditPlanManagement.store"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/admin/plans/{plan}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch: operations["creditPlanManagement.update"];
        trace?: never;
    };
    "/admin/plans/{plan}/activate": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: operations["creditPlanManagement.activate"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/admin/plans/{plan}/deactivate": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: operations["creditPlanManagement.deactivate"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/admin/credit-purchases": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Credit checkouts, newest first; `from` and `to` are the Philippine days they were started. Like credit
         *     sales, they follow only the place and store-status filters, never the booking-type or shopper filters
         */
        get: operations["creditPurchaseReview.index"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/admin/credit-purchases/export": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["creditPurchaseReview.export"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/admin/credit-purchases/{purchase}/confirm": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: operations["creditPurchaseReview.confirm"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/admin/credit-purchases/{purchase}/reject": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: operations["creditPurchaseReview.reject"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/bookings/{booking}/parcels/{parcel}/deferred-cod": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["deferredCod.show"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/bookings/{booking}/parcels/{parcel}/deferred-cod/request": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: operations["deferredCod.request"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/bookings/{booking}/parcels/{parcel}/deferred-cod/reimbursement-reference": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: operations["deferredCod.reimbursementReference"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/store-owner/bookings/{booking}/parcels/{parcel}/deferred-cod/mark-paid": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: operations["deferredCod.markPaid"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/store-owner/bookings/{booking}/parcels/{parcel}/deferred-cod/confirm-reimbursement": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: operations["deferredCod.confirmReimbursement"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/store-owner/deferred-cod": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["deferredCod.ownerIndex"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/store-owner/bookings/{booking}/parcels/{parcel}/deferred-cod": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["deferredCod.ownerShow"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/store-owner/bookings/{booking}/parcels/{parcel}/deferred-cod/mark-defaulted": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: operations["deferredCod.markDefaulted"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/notifications": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["notification.index"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/notifications/unread-count": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["notification.unreadCount"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/notifications/{notification}/read": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch: operations["notification.read"];
        trace?: never;
    };
    "/notifications/read-all": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: operations["notification.readAll"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/admin/audit-logs": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["oversight.auditLogs"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/admin/system-activity": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["oversight.systemActivity"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/admin/bookings": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Bookings under the Analytics filter bar, by when they were made */
        get: operations["oversight.bookings"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/admin/bookings/export": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["oversight.bookingsExport"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/admin/transactions": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * One row per payment, one purpose each; amounts of different purposes are never summed. Credit
         *     purchase payments follow only the place and store-status filters, as credit sales do
         */
        get: operations["oversight.transactions"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/admin/transactions/export": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["oversight.transactionsExport"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/admin/ratings": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["oversight.ratings"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/admin/ratings/export": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["oversight.ratingsExport"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/admin/parcel-issues": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["parcelIssue.index"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/admin/parcel-issues/{issue}/evidence": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["parcelIssue.evidence"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/bookings/{booking}/adjustments/{adjustment}/approve": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: operations["paymentAdjustment.approve"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/bookings/{booking}/adjustments/{adjustment}/evidence/{evidence}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["paymentAdjustment.evidence"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/bookings/{booking}/payment-disputes": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: operations["paymentDispute.shopperOpen"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/bookings/{booking}/payment-disputes/{dispute}/evidence": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: operations["paymentDispute.shopperAppend"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/bookings/{booking}/payment-disputes/{dispute}/evidence/{evidence}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["paymentDispute.shopperEvidence"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/store-owner/bookings/{booking}/payment-disputes": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: operations["paymentDispute.ownerOpen"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/store-owner/bookings/{booking}/payment-disputes/{dispute}/evidence": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: operations["paymentDispute.ownerAppend"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/store-owner/bookings/{booking}/payment-disputes/{dispute}/evidence/{evidence}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["paymentDispute.ownerEvidence"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/admin/payment-disputes/{dispute}/resolve": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: operations["paymentDispute.resolve"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/admin/payment-disputes/{dispute}/evidence/{evidence}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["paymentDispute.evidence"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/admin/payment-adjustments/{adjustment}/evidence/{evidence}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["paymentDispute.adjustmentEvidence"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/bookings/{booking}/payment-references": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["paymentReference.index"];
        put?: never;
        post: operations["paymentReference.store"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/pricing-policy": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["pricingPolicy.show"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/admin/pricing-policy": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["pricingPolicyManagement.show"];
        put?: never;
        post: operations["pricingPolicyManagement.store"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/admin/pricing-policy/versions": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["pricingPolicyManagement.versions"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/admin/pricing-policy/preview": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: operations["pricingPolicyManagement.preview"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/bookings/{booking}/payment-references/{paymentReference}/proof": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["privatePaymentProof.shopper"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/store-owner/payment-references/{paymentReference}/proof": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["privatePaymentProof.owner"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/bookings/{booking}/payment-qr/{provider}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["privatePaymentQr"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/store-owner/store-application/documents/{document}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["privateStoreDocument"];
        put?: never;
        post?: never;
        delete: operations["storeApplication.destroyDocument"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/bookings/{booking}/rating": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: operations["rating.store"];
        delete?: never;
        options?: never;
        head?: never;
        patch: operations["rating.update"];
        trace?: never;
    };
    "/readiness": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["readiness"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/bookings/{booking}/parcels/{parcel}/receipt-photo": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** The shopper's own view of the photo taken when their parcel was received */
        get: operations["receiptPhoto.shopper"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/store-owner/bookings/{booking}/parcels/{parcel}/receipt-photo": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["receiptPhoto.show"];
        put?: never;
        post: operations["receiptPhoto.replace"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/admin/reports/catalogue": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Every section a report can carry (with its page orientation and who may read it) and the templates */
        get: operations["report.catalogue"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/admin/reports": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["report.index"];
        put?: never;
        post: operations["report.store"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/admin/reports/{report}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["report.show"];
        put?: never;
        post?: never;
        delete: operations["report.destroy"];
        options?: never;
        head?: never;
        /** Saves the draft: any of title, step and the whole settings */
        patch: operations["report.update"];
        trace?: never;
    };
    "/admin/reports/{report}/preview": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * The draft's pages as they will print: one HTML document of fixed A4 sheets (portrait or
         *     landscape), and the page list. Show it in a sandboxed frame; it runs no scripts
         */
        get: operations["report.preview"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/admin/reports/{report}/generate": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Starts making the PDF in the background; poll the report for `progress`. Also retries a failed one */
        post: operations["report.generate"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/admin/reports/{report}/pdf": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** The built PDF. Every download is written to the audit log */
        get: operations["report.pdf"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/admin/report-pins": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["reportPin.index"];
        put?: never;
        post: operations["reportPin.store"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/admin/report-pins/{pin}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post?: never;
        delete: operations["reportPin.destroy"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/admin/report-schedules": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["reportSchedule.index"];
        put?: never;
        post: operations["reportSchedule.store"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/admin/report-schedules/recipients": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Active administrators a schedule can mail: names only */
        get: operations["reportSchedule.recipients"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/admin/report-schedules/{schedule}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post?: never;
        delete: operations["reportSchedule.destroy"];
        options?: never;
        head?: never;
        patch: operations["reportSchedule.update"];
        trace?: never;
    };
    "/shopper-operations": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["shopperOperation"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/shopper-operations/close": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: operations["shopperOperation.close"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/store-owner/store-application": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["storeApplication.show"];
        put?: never;
        post: operations["storeApplication.store"];
        delete?: never;
        options?: never;
        head?: never;
        patch: operations["storeApplication.update"];
        trace?: never;
    };
    "/store-owner/store-application/documents": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: operations["storeApplication.upload"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/store-owner/store-application/submit": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: operations["store-application.submit"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/store-owner/store-application/withdraw": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: operations["store-application.withdraw"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/admin/store-applications": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["storeApplicationReview.index"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/admin/store-applications/cities": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** The cities applications come from, for the area filter. Drafts aren't applications yet */
        get: operations["storeApplicationReview.cities"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/admin/store-applications/export": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** The same rows as the list (same status, city, search and sort), as a styled Excel download */
        get: operations["storeApplicationReview.export"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/admin/store-applications/{application}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["storeApplicationReview.show"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/admin/store-applications/{application}/documents/{document}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["storeApplicationReview.document"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/admin/store-applications/{application}/approve": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: operations["storeApplicationReview.approve"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/admin/store-applications/{application}/reject": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: operations["storeApplicationReview.reject"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/admin/store-applications/{application}/request-changes": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: operations["storeApplicationReview.requestChanges"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/stores": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["storeDiscovery.index"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/stores/{store}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["storeDiscovery.show"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/stores/{store}/availability": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["storeDiscovery.availability"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/stores/{store}/ratings": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["storeDiscovery.ratings"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/stores/{store}/photo": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** The listed store's latest approved storefront photo */
        get: operations["storeDiscovery.photo"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/admin/stores": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["storeManagement.index"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/admin/stores/counts": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** How many stores each filter holds, for the filter tags */
        get: operations["storeManagement.counts"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/admin/stores/cities": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** The cities the network's stores are in, for the area filter */
        get: operations["storeManagement.cities"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/admin/stores/export": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** The same rows as the list (same filter, city, search and sort; `ids` narrows it to picked rows), as a styled Excel download */
        get: operations["storeManagement.export"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/admin/stores/{store}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["storeManagement.show"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch: operations["storeManagement.update"];
        trace?: never;
    };
    "/admin/stores/{store}/analytics": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * One store's bookings, its service-fee income and its credit movements over the range. Store fees
         *     are the store's own income and are never added to anything else. `previous_total` counts the
         *     bookings of the same-length range just before. `credits` sums the ledger by entry type
         */
        get: operations["storeManagement.analytics"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/admin/stores/{store}/analytics/export": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** The store page's figures for the range, one sheet per picked section, as a styled Excel download */
        get: operations["storeManagement.analyticsExport"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/admin/stores/{store}/credit-ledger": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** The store's credit ledger, newest first */
        get: operations["storeManagement.ledger"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/admin/stores/{store}/credit-adjustments": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Adds parcel credits as a manual ledger adjustment. No money moves, so it never counts as a sale */
        post: operations["storeManagement.adjustCredits"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/admin/stores/{store}/deactivate": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: operations["storeManagement.deactivate"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/admin/stores/{store}/reactivate": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: operations["storeManagement.reactivate"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/store-owner/bookings": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["storeOwnerBooking.index"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/store-owner/bookings/{booking}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["storeOwnerBooking.show"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/store-owner/bookings/{booking}/accept": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: operations["storeOwnerBookingDecision.accept"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/store-owner/bookings/{booking}/decline": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: operations["storeOwnerBookingDecision.decline"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/store-owner/booking-acceptances": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: operations["storeOwnerBookingQrPreview"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/store-owner/claim-verifications": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: operations["storeOwnerClaimVerification.store"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/store-owner/claim-verifications/{verification}/complete": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: operations["storeOwnerClaimVerification.complete"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/store-owner/dashboard/summary": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["storeOwnerDashboard"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/store-owner/transactions": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["storeOwnerHistory.transactions"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/store-owner/earnings": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * `total` is service fees plus kept COD conversion fees (BookingEarnings); both parts are served
         *     separately. `days` (only when both `from` and `to` are given) lists every Philippine day of the
         *     window, zero days included; `by_method` splits the same total by how each booking was paid.
         *     Deferred-COD premiums the shopper repaid are reported beside the total and are never part of it
         */
        get: operations["storeOwnerHistory.earnings"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/store-owner/ratings": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["storeOwnerHistory.ratings"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/store-owner/parcels": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["storeOwnerParcel"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/store-owner/bookings/{booking}/parcels/{parcel}/issues": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: operations["storeOwnerParcelIssue"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/store-owner/bookings/{booking}/parcels/{parcel}/receive": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: operations["storeOwnerParcelReceipt"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/store-owner/bookings/{booking}/parcels/{parcel}/adjustments": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: operations["storeOwnerPaymentAdjustment"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/store-owner/bookings/{booking}/adjustments/{adjustment}/evidence/{evidence}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["storeOwnerPaymentAdjustment.evidence"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/store-owner/payment-references": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["storeOwnerPaymentReference.index"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/store-owner/payment-references/{paymentReference}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["storeOwnerPaymentReference.show"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/store-owner/payment-references/{paymentReference}/confirm": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: operations["storeOwnerPaymentReference.confirm"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/store-owner/payment-references/{paymentReference}/reject": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: operations["storeOwnerPaymentReference.reject"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/store-owner/bookings/{booking}/refunds": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: operations["storeOwnerRefund"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/store-owner/store": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["storeOwnerStore.show"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch: operations["storeOwnerStore.update"];
        trace?: never;
    };
    "/store-owner/store/photo": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** The owner's current storefront photo, whether or not the store is listed yet */
        get: operations["storeOwnerStore.photo"];
        put?: never;
        /** Replaces the storefront photo. An approved store's photo shows to shoppers at once */
        post: operations["storeOwnerStore.updatePhoto"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/store-owner/store/settings": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["storeOwnerStore.settings"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch: operations["storeOwnerStore.updateSettings"];
        trace?: never;
    };
    "/store-owner/store/open": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Opens the store to shoppers once setup is done; repeating it changes nothing */
        post: operations["storeOwnerStore.open"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/store-owner/store/availability": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["storeOwnerStore.availability"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/transactions": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["transaction.index"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/transactions/{booking}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["transaction.show"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
}
export type webhooks = Record<string, never>;
export interface components {
    schemas: {
        /** AdjustStoreCreditsRequest */
        AdjustStoreCreditsRequest: {
            "Idempotency-Key": string;
            /** @description Parcel credits to add, 1 to 500 at a time. */
            credits: number;
            /** @enum {string} */
            why: "goodwill" | "fix_mistake" | "promotion";
            /** @description Kept in the audit log and shown to the owner. */
            reason: string;
        };
        /** AdminAccountResource */
        AdminAccountResource: {
            id: number;
            name: string;
            first_name: string;
            last_name: string;
            email: string;
            mobile_number: string | null;
            role: string;
            is_active: boolean;
            email_verified: boolean;
            deactivated_at: string | null;
            created_at: string | null;
            /** @description List rows only. */
            bookings_count?: number;
            /** @description List rows only: overdue Deferred COD, or null when nothing is overdue. */
            cod_overdue?: {
                amount: string;
                since: string | null;
            } | null;
            status_history?: {
                from: string;
                to: string;
                reason: string | null;
                actor: {
                    id: number;
                    name: string;
                } | null;
                occurred_at: string | null;
            }[];
            /** @description Account page only; null for anyone who isn't a shopper. */
            activity?: {
                bookings: number;
                completed: number;
                ratings_left: number;
                by_type: {
                    [key: string]: number;
                };
                money_owed: {
                    amount: string;
                    due_at: string | null;
                    overdue: boolean;
                    store: {
                        id: number;
                        name: string;
                    } | null;
                } | null;
                top_stores: {
                    id: number;
                    name: string;
                    bookings: number;
                }[];
            } | null;
            /** @description Account page only: profile changes made by head office, oldest first. */
            profile_edits?: {
                actor: {
                    id: number;
                    name: string;
                } | null;
                fields: string[];
                reason: string | null;
                occurred_at: string | null;
            }[];
        };
        /** AdminAlertResource */
        AdminAlertResource: {
            id: string;
            severity: string;
            type: string;
            message: string;
            context: {
                [key: string]: unknown;
            };
            occurred_at: string | null;
        };
        /** AdminAuditLogResource */
        AdminAuditLogResource: {
            id: number;
            actor?: {
                id: number;
                role: string;
                name: string;
            } | null;
            subject_type: string | null;
            subject_id: number | null;
            /** @description A readable name for what the event touched; null when the type has none or the row is gone. */
            subject_label: string | null;
            action: string;
            outcome: string;
            metadata: string;
            occurred_at: string | null;
        };
        /** AdminBookingResource */
        AdminBookingResource: {
            id: number;
            booking_type: string;
            status: string;
            store: {
                id: number;
                name: string;
            };
            shopper_id: number;
            service_fee: string;
            currency: string;
            payment_method: string;
            payment_status: string;
            parcel_count: number;
            cod_parcel_count: number;
            created_at: string | null;
            completed_at: string | null;
        };
        /** AdminCreditLedgerEntryResource */
        AdminCreditLedgerEntryResource: {
            id: number;
            /** @description purchase_credit, parcel_debit, adjustment_credit, adjustment_debit, reversal or welcome_credit. */
            entry_type: string;
            /** @description Credits added (positive) or used (negative). */
            delta: number;
            occurred_at: string | null;
            booking_id: number | null;
            purchase: {
                id: number;
                plan_name: string;
            } | null;
            actor: {
                id: number;
                name: string;
            } | null;
            /** @description Head office adjustments only: goodwill, fix_mistake or promotion. */
            why: string | null;
            /** @description Head office adjustments only. */
            reason: string | null;
            /** @description Welcome credits only: the pricing policy version that granted them. */
            policy_version: number | null;
        };
        /** AdminLoginRequest */
        AdminLoginRequest: {
            /** Format: email */
            email: string;
        };
        /** AdminMutationRequest */
        AdminMutationRequest: {
            "Idempotency-Key": string;
        };
        /** AdminPricingPolicyResource */
        AdminPricingPolicyResource: {
            version: number;
            small_fee_min: string;
            small_fee_max: string;
            small_fee_default: string;
            medium_fee_min: string;
            medium_fee_max: string;
            medium_fee_default: string;
            conversion_rate_min: string;
            conversion_rate_max: string;
            conversion_rate_default: string;
            deferred_premium_rate_min: string;
            deferred_premium_rate_max: string;
            deferred_premium_rate_default: string;
            welcome_credits: number;
            reason: string;
            actor_user_id: number | null;
            /** @description Null when the version came from a migration or seed rather than an administrator. */
            actor_name: string | null;
            stores_adjusted: number;
            created_at: string | null;
        };
        /** AdminRatingResource */
        AdminRatingResource: {
            id: number;
            booking_id: number;
            store: {
                id: number;
                name: string;
            };
            shopper_id: number;
            score: number;
            comment: string;
            is_visible: boolean;
            created_at: string | null;
        };
        /** AdminReasonRequest */
        AdminReasonRequest: {
            "Idempotency-Key": string;
            reason: string;
        };
        /** AdminReportFindingNoteResource */
        AdminReportFindingNoteResource: {
            finding: string;
            headline: string | null;
            why: string | null;
            recommendation: string | null;
        };
        /** AdminReportPinResource */
        AdminReportPinResource: {
            id: number;
            section: string;
            label: string;
            scope: {
                level: string | null;
                area: string | null;
                store_status: string | null;
                shopper_status: string | null;
                types: string | null;
            };
            /** @description For a pinned finding: which finding it is. */
            finding: string | null;
            note: {
                headline: string | null;
                why: string | null;
                recommendation: string | null;
            } | null;
            created_at: string | null;
        };
        /** AdminReportResource */
        AdminReportResource: {
            id: number;
            title: string;
            template: string;
            status: string;
            step: number;
            definition: {
                period: {
                    preset: string;
                    from: string | null;
                    to: string | null;
                };
                compare: boolean;
                area: {
                    level: string;
                    code: string;
                } | null;
                audience: string;
                show_store_names: boolean;
                confidential: boolean;
                sections: components["schemas"]["AdminReportSectionResource"][];
            };
            progress: {
                done: number;
                total: number;
                label: string | null;
            } | null;
            period: {
                from: string;
                to: string;
            } | null;
            pages: number | null;
            size_bytes: number | null;
            error: string | null;
            /** @description Plain text to paste into a message: the headline figures and findings, as built. */
            summary: string | null;
            scheduled: boolean;
            author?: {
                id: number;
                name: string;
            } | null;
            generated_at: string | null;
            created_at: string | null;
            updated_at: string | null;
        };
        /** AdminReportScheduleResource */
        AdminReportScheduleResource: {
            id: number;
            title: string;
            template: string;
            frequency: string;
            day: number;
            time: string;
            active: boolean;
            audience: string;
            sections: number;
            recipients: {
                id: number;
                name: string;
            }[];
            last_run_at: string | null;
            next_run_at: string;
        };
        /** AdminReportSectionResource */
        AdminReportSectionResource: {
            key: string;
            on: boolean;
            /** @description chart, table or both; null for sections with one fixed layout. */
            format: string | null;
            label: string | null;
            note: {
                headline: string | null;
                why: string | null;
                recommendation: string | null;
            } | null;
            /** @description Notes on single findings (findings section only). */
            finding_notes: components["schemas"]["AdminReportFindingNoteResource"][];
            /** @description A pinned view's own filters, or null to use the report's. */
            scope: {
                level: string | null;
                area: string | null;
                store_status: string | null;
                shopper_status: string | null;
                types: string | null;
            } | null;
        };
        /** AdminStoreApplicationResource */
        AdminStoreApplicationResource: {
            id: number;
            name: string;
            address: string;
            barangay: string;
            city: string;
            status: string;
            listing_status: string;
            review_reason: string | null;
            submitted_at: string | null;
            reviewed_at: string | null;
            reviewer?: {
                id: number;
                name: string;
            } | null;
            owner?: {
                id: number;
                name: string;
                email: string;
                mobile_number: string | null;
            };
            /** @description Most parcels the store will hold, or null before the owner sets it. */
            parcel_capacity?: number | null;
            hours?: components["schemas"]["AdminStoreHourResource"][];
            documents?: components["schemas"]["AdminStoreDocumentResource"][];
            history?: components["schemas"]["AdminStoreStatusHistoryResource"][];
        };
        /** AdminStoreDocumentResource */
        AdminStoreDocumentResource: {
            id: number;
            document_type: string;
            review_status: string;
            review_reason: string | null;
            /** @description Calendar date (Y-m-d), or null when the document never expires. */
            expires_on: string | null;
            original_name: string;
            mime_type: string;
            size_bytes: number;
        };
        /** AdminStoreHourResource */
        AdminStoreHourResource: {
            /** @description ISO weekday, 1 = Monday. */
            weekday: number;
            is_closed: boolean;
            opens_at: string | null;
            closes_at: string | null;
        };
        /** AdminStoreResource */
        AdminStoreResource: {
            id: number;
            name: string;
            address: string;
            barangay: string;
            city: string;
            application_status: string;
            listing_status: string;
            owner?: {
                id: number;
                name: string;
                email: string;
                mobile_number: string | null;
                is_active: boolean;
            };
            /** @description Null until the owner finishes store setup. */
            capacity?: {
                maximum: number;
                reserved: number;
                held: number;
            } | null;
            /** @description The ledger balance, the credits reserved by accepted bookings, and what is free for new parcels. */
            credits: {
                balance: number;
                reserved: number;
                available: number;
            };
            bookings_count: number | null;
            ratings_count: number | null;
            /** @description Average of the ratings shoppers can see, or null when there are none. */
            ratings_avg: number | null;
            created_at: string | null;
            reviewed_at: string | null;
            status_history?: components["schemas"]["AdminStoreStatusHistoryResource"][];
        };
        /** AdminStoreStatusHistoryResource */
        AdminStoreStatusHistoryResource: {
            /** @description `application` or `listing`. */
            type: string;
            from: string | null;
            to: string;
            reason: string | null;
            occurred_at: string | null;
            actor: {
                id: number;
                name: string;
            } | null;
        };
        /** AdminTransactionResource */
        AdminTransactionResource: {
            id: number;
            booking_id: number | null;
            credit_purchase_id: number | null;
            store: {
                id: number;
                name: string;
            } | null;
            purpose: string;
            payment_method: string;
            amount: string;
            currency: string;
            status: string;
            external_reference_hint: string | null;
            submitted_at: string | null;
            verified_at: string | null;
        };
        /** AppendPaymentDisputeEvidenceRequest */
        AppendPaymentDisputeEvidenceRequest: {
            /**
             * Format: binary
             * @description Maximum file size: 5120 kilobytes.
             */
            evidence: string;
        };
        /** ApproveStoreApplicationRequest */
        ApproveStoreApplicationRequest: {
            "Idempotency-Key": string;
            document_ids: number[];
        };
        /** BookingDecisionRequest */
        BookingDecisionRequest: {
            booking_qr?: string | null;
        };
        /** BookingEventResource */
        BookingEventResource: {
            id: number;
            type: string;
            from_state: string | null;
            to_state: string | null;
            occurred_at: string;
        };
        /** BookingOptionsResource */
        BookingOptionsResource: {
            terms_version: string;
            terms_text: string;
            /** @constant */
            currency: "PHP";
            /** @constant */
            timezone: "Asia/Manila";
            walk_in_reservation_hours: number;
            pre_scheduled_reservation_hours: number;
            /** @constant */
            maximum_parcels: 5;
            scheduled_horizon_days: number;
            on_demand_response_minutes: number;
            booking_qr_ttl_hours: number;
            payment_due_minutes: number;
            payment_correction_minutes: number;
            on_demand_reservation_hours: number;
            deferred_cod_eligible: boolean;
        };
        /** BookingQrPreviewRequest */
        BookingQrPreviewRequest: {
            booking_qr: string;
        };
        /** BookingQuoteRequest */
        BookingQuoteRequest: {
            booking_type: components["schemas"]["BookingType"];
            service_fee_payment_method: components["schemas"]["PaymentMethod"];
            parcels: {
                size_category: components["schemas"]["ParcelSize"];
                /** @description Content does not change the price, so a quote may be asked for before it is chosen. */
                content_category?: components["schemas"]["ParcelContentCategory"];
                is_cod: boolean;
                cod_amount?: string | (number | null);
                deferred_cod_requested?: boolean;
                cod_funding?: {
                    /** @enum {string} */
                    mode?: "cash" | "digital" | "mixed";
                    /** @enum {string|null} */
                    digital_payment_provider?: "gcash" | "maya" | null;
                    digital_cod_amount?: string | (number | null);
                    cash_cod_amount?: string | (number | null);
                } | null;
                /** Format: date */
                expected_from?: string;
                /** Format: date */
                expected_until?: string;
            }[];
        };
        /** BookingResource */
        BookingResource: {
            id: number;
            store_id: number;
            booking_type: string;
            status: string;
            service_fee: string;
            currency: string;
            service_fee_payment_method: string;
            payment_status: string;
            response_deadline_at: string | null;
            payment_due_at: string | null;
            payment_correction_due_at: string | null;
            payment_review_paused_at: string | null;
            payment_deadline_at: string | null;
            decision_requires_booking_qr: boolean;
            /**
             * @description Whether the owning store could take this pending request right now: one space and one
             *     credit per parcel, the same arithmetic as the booking quote.
             */
            acceptance_check?: {
                capacity: {
                    required: number;
                    available: number;
                    is_available: boolean;
                };
                credits: {
                    required: number;
                    available: number;
                    is_available: boolean;
                };
            };
            /** @description What the shopper still owes before activation, per method (cash and each wallet). */
            payment_outstanding?: {
                payment_method: string;
                amount: string;
            }[];
            /** @description Booking payments still waiting on the store: a receipt to verify or cash to collect. */
            open_payment_references?: components["schemas"]["PaymentReferenceSummaryResource"][];
            payment_review_state?: {
                submitted_attempts: number;
                rejected_attempts: number;
                is_paused: boolean;
            };
            accepted_at: string | null;
            activated_at: string | null;
            completed_at: string | null;
            declined_at: string | null;
            cancelled_at: string | null;
            expired_at: string | null;
            notes: string | null;
            decision_reason: string | null;
            cancellation_reason: string | null;
            submitted_pricing_snapshot: {
                service_fee: {
                    combined_service_fee: string;
                    line_items: {
                        parcel_index: number;
                        size_category: string;
                        allocated_fee: string;
                    }[];
                };
                cod: {
                    parcels: {
                        parcel_index: number;
                        cod_amount: string;
                        cod_funding_mode: string;
                        digital_payment_provider: string | null;
                        digital_cod_amount: string;
                        cash_cod_amount: string;
                        cod_conversion_rate: string;
                        cod_conversion_fee: string;
                        digital_expected_total: string;
                        cash_expected_total: string;
                        total_expected_amount?: string;
                    }[];
                    totals: {
                        cod_amount: string;
                        digital_cod_amount: string;
                        cash_cod_amount: string;
                        cod_conversion_fee: string;
                        digital_expected_total: string;
                        cash_expected_total: string;
                        total_expected_amount: string;
                    };
                };
                totals: {
                    service_fee: string;
                    cod_amount: string;
                    cod_conversion_fee: string;
                    digital_due: string;
                    cash_due: string;
                    grand_total: string;
                };
                deferred_reimbursement_estimates?: {
                    parcel_index: number;
                    principal_amount: string;
                    cash: {
                        /** @constant */
                        currency: "PHP";
                        principal_amount: string;
                        conversion_enabled: boolean;
                        conversion_rate: string;
                        conversion_fee: string;
                        premium_rate: string;
                        premium_fee: string;
                        total_due: string;
                    };
                    digital: {
                        /** @constant */
                        currency: "PHP";
                        principal_amount: string;
                        conversion_enabled: boolean;
                        conversion_rate: string;
                        conversion_fee: string;
                        premium_rate: string;
                        premium_fee: string;
                        total_due: string;
                    } | null;
                }[];
            } | null;
            store?: {
                id: number;
                name: string;
                address: string;
                barangay: string;
                city: string;
            };
            shopper?: {
                id: number;
                first_name: string;
                last_initial: string;
            };
            parcels?: components["schemas"]["ParcelResource"][];
            parcel_summary?: {
                total: number;
                pending: number;
                received: number;
                claimed: number;
                expired: number;
            };
            /** @description Completed, paid bookings, owner viewers only: service fee plus the COD conversion fees the store kept. */
            earned?: {
                service_fee: string;
                cod_conversion_fee: string;
                total: string;
            };
            /**
             * @description `is_base_fee` is true only on bookings accepted under the retired base-fee model; each
             *     parcel's `allocated_fee` is its true share either way, so the sum is still the booking fee.
             */
            fee_breakdown?: {
                combined_service_fee: string;
                line_items: {
                    parcel_id: number;
                    parcel_index: number;
                    size_category: string;
                    allocated_fee: string;
                    is_base_fee: boolean;
                }[];
            };
            payment_breakdown?: {
                service_fee: {
                    amount: string;
                    payment_method: string;
                };
                parcels: {
                    parcel_id: number;
                    parcel_index: number;
                    cod_amount: string;
                    cod_funding_mode: string;
                    digital_payment_provider: string | null;
                    digital_cod_amount: string | null;
                    cash_cod_amount: string | null;
                    cod_conversion_rate: string | null;
                    cod_conversion_fee: string | null;
                    digital_expected_total: string | null;
                    cash_expected_total: string | null;
                }[];
                totals: {
                    service_fee: string;
                    cod_amount: string;
                    cod_conversion_fee: string | null;
                    digital_due: string | null;
                    cash_due: string | null;
                    grand_total: string | null;
                };
            };
            payment_receiver_instructions?: components["schemas"]["PaymentReceiverInstructionsResource"][];
            payment_obligations?: components["schemas"]["PaymentObligationResource"][];
            payment_adjustments?: components["schemas"]["PaymentAdjustmentResource"][];
            payment_disputes?: components["schemas"]["PaymentDisputeResource"][];
            rating?: components["schemas"]["RatingResource"] | null;
            allowed_actions: [
                "accept",
                "decline"
            ] | [
                "cancel"
            ] | [
                "confirm_cash_payment"
            ] | ("submit_payment" | "cancel")[] | unknown[];
            created_at: string | null;
            updated_at: string | null;
        };
        /**
         * BookingStatus
         * @enum {string}
         */
        BookingStatus: "pending" | "payment_required" | "active" | "completed" | "declined" | "cancelled" | "expired";
        /**
         * BookingType
         * @enum {string}
         */
        BookingType: "walk_in" | "pre_scheduled" | "on_demand";
        /** ClaimCredentialResource */
        ClaimCredentialResource: {
            qr_payload: string | null;
            generation: number;
            expires_at: string;
        };
        /** ClaimVerificationResource */
        ClaimVerificationResource: {
            id: number;
            result: string;
            booking_id?: number;
            parcel_id: number;
            parcel_status?: string;
            verified_at: string;
            expires_at: string | null;
            completed_at: string | null;
            release_eligibility: {
                is_eligible: boolean;
                blocking_reasons: unknown[];
            };
        };
        /** ConfirmCashBookingPaymentRequest */
        ConfirmCashBookingPaymentRequest: {
            submitted_amount?: number | null;
            allocations?: {
                payment_obligation_id: number;
                amount: number;
            }[] | null;
        };
        /** ConfirmReimbursementRequest */
        ConfirmReimbursementRequest: {
            payment_method: components["schemas"]["PaymentMethod"];
            external_reference?: string | null;
        };
        /** CourierSettlementPaymentRequest */
        CourierSettlementPaymentRequest: {
            actual_cod_amount: number;
            notes?: string | null;
            /**
             * Format: binary
             * @description Maximum file size: 5120 kilobytes.
             */
            evidence?: string | null;
        };
        /** CourierSettlementReasonRequest */
        CourierSettlementReasonRequest: {
            reason: string;
            /**
             * Format: binary
             * @description Maximum file size: 5120 kilobytes.
             */
            evidence?: string | null;
        };
        /** CourierSettlementResource */
        CourierSettlementResource: {
            id: number | null;
            parcel_id: number;
            status: string;
            funding_source: string;
            expected_cod_amount: string | null;
            actual_cod_amount: string | null;
            effective_cod_amount: string | null;
            currency: string;
            approved_adjustment_id: number | null;
            paid_at: string | null;
            refused_at: string | null;
            reversed_at: string | null;
            recovered_at: string | null;
            allowed_actions: [
                "recovery"
            ];
            events?: {
                id: number;
                type: string;
                actor_user_id: number | null;
                reason: string | null;
                has_evidence: boolean;
                occurred_at: string;
            }[];
        };
        /** CreateBookingRequest */
        CreateBookingRequest: {
            store_id: number;
            booking_type: components["schemas"]["BookingType"];
            service_fee_payment_method: components["schemas"]["PaymentMethod"];
            notes?: string | null;
            /** @enum {string} */
            terms_version: "v1";
            parcels: {
                courier_name?: string | null;
                tracking_number?: string | null;
                description?: string | null;
                size_category: components["schemas"]["ParcelSize"];
                content_category: components["schemas"]["ParcelContentCategory"];
                is_cod: boolean;
                cod_amount?: string | (number | null);
                deferred_cod_requested?: boolean;
                cod_funding?: {
                    /** @enum {string} */
                    mode?: "cash" | "digital" | "mixed";
                    /** @enum {string|null} */
                    digital_payment_provider?: "gcash" | "maya" | null;
                    digital_cod_amount?: string | (number | null);
                    cash_cod_amount?: string | (number | null);
                } | null;
                /** Format: date */
                expected_from?: string;
                /** Format: date */
                expected_until?: string;
            }[];
        };
        /** CreateCreditPlanRequest */
        CreateCreditPlanRequest: {
            code: string;
            name: string;
            parcel_credits: number;
            price: number;
            /** @enum {string} */
            currency?: "PHP";
            is_active?: boolean;
        };
        /**
         * CreateReportRequest
         * @description A new report draft from a template, from pinned Analytics views (`template=pinned` with `pin_ids`),
         *     or from the Analytics view on screen (`view`: its sections, filters and dates).
         */
        CreateReportRequest: {
            "Idempotency-Key": string;
            title: string;
            /** @enum {string} */
            template: "exec" | "net" | "money" | "blank" | "pinned" | "view";
            pin_ids?: number[] | null;
            view?: {
                sections?: ("key_numbers" | "findings" | "booking_demand" | "booking_heatmap" | "demand_calendar" | "booking_funnel" | "booking_outcomes" | "network_growth" | "parcel_space" | "store_league" | "area_map" | "service_quality" | "money_overview" | "money_flows" | "credit_sales" | "deferred_cod")[];
                /** Format: date */
                from?: string;
                /** Format: date */
                to?: string;
                scope?: {
                    /** @enum {string|null} */
                    level?: "region" | "province" | "city" | "barangay" | null;
                    area?: string | null;
                    store_status?: string | null;
                    /** @enum {string|null} */
                    shopper_status?: "all" | "active" | null;
                    types?: string | null;
                } | null;
            };
        };
        /** CreateStoreApplicationRequest */
        CreateStoreApplicationRequest: {
            name: string;
            address: string;
            barangay: string;
            city: string;
            latitude: number;
            longitude: number;
            description?: string | null;
        };
        /** CreditLedgerEntryResource */
        CreditLedgerEntryResource: {
            id: number;
            entry_type: string;
            delta: number;
            booking_id: number | null;
            parcel_id: number | null;
            occurred_at: string | null;
        };
        /** CreditPlanResource */
        CreditPlanResource: {
            id: number;
            code: string;
            name: string;
            parcel_credits: number;
            price: string;
            currency: string;
            is_active: boolean;
            created_at: string | null;
            updated_at: string | null;
        };
        /** CreditPurchaseResource */
        CreditPurchaseResource: {
            id: number;
            plan_code: string;
            plan_name: string;
            parcel_credits: number;
            amount: string;
            currency: string;
            status: string;
            /** @description The PayMongo page to pay on; only while the purchase is waiting, and only for its store owner (never in the admin list). */
            checkout_url: string | null;
            store?: {
                id: number;
                name: string;
            };
            payment: components["schemas"]["PaymentReferenceResource"] | null;
            created_at: string | null;
            submitted_at: string | null;
            confirmed_at: string | null;
            rejected_at: string | null;
            rejection_reason: string;
        };
        /** DeclineBookingRequest */
        DeclineBookingRequest: {
            reason: string;
            booking_qr?: string | null;
        };
        /** DefaultDeferredCodRequest */
        DefaultDeferredCodRequest: {
            "Idempotency-Key": string;
            reason: string;
        };
        /** DeferredCodReimbursementBreakdownResource */
        DeferredCodReimbursementBreakdownResource: {
            currency: string;
            principal_amount: string;
            conversion_rate: string | null;
            premium_rate: string | null;
            options: components["schemas"]["DeferredCodReimbursementOptionResource"][];
            selected_method: string | null;
            selected_total_due: string | null;
            allocated_amount: string;
            outstanding_amount: string;
            is_satisfied: boolean;
            is_estimate: boolean;
        };
        /** DeferredCodReimbursementOptionResource */
        DeferredCodReimbursementOptionResource: {
            payment_method: string;
            conversion_fee: string;
            premium_fee: string;
            /**
             * @description Non-zero only on a claim-settled booking, where the counter payment also covers the
             *     booking service fee. Every other reimbursement paid its fee before activation.
             */
            service_fee: string;
            total_due: string;
        };
        /** DeferredCodResource */
        DeferredCodResource: {
            id: number;
            parcel_id: number;
            cod_amount: string;
            max_coverage: string;
            status: string;
            requested_at: string | null;
            accepted_at: string | null;
            paid_by_store_at: string | null;
            reimbursement_due_at: string | null;
            is_overdue: boolean;
            reimbursed_at: string | null;
            defaulted_at: string | null;
            default_reason: string;
            reimbursement_breakdown: components["schemas"]["DeferredCodReimbursementBreakdownResource"];
        };
        /**
         * DeferredCodStatus
         * @enum {string}
         */
        DeferredCodStatus: "pending" | "paid_by_store" | "reimbursed" | "defaulted" | "cancelled";
        /** DeviceResource */
        DeviceResource: {
            id: number;
            platform: string;
            label: string | null;
            /** Format: date-time */
            last_seen_at: string | null;
            /** Format: date-time */
            revoked_at: string | null;
        };
        /**
         * DisputeResolutionDisposition
         * @enum {string}
         */
        DisputeResolutionDisposition: "approve_adjustment" | "cancel_adjustment" | "resolve_only";
        /**
         * DocumentType
         * @enum {string}
         */
        DocumentType: "business_permit" | "government_id" | "barangay_clearance" | "store_photo";
        /**
         * EditAccountProfileRequest
         * @description The same fields a shopper can change themselves. Email, password and wallets are never edited here.
         */
        EditAccountProfileRequest: {
            "Idempotency-Key": string;
            first_name: string;
            last_name: string;
            /** @description A Philippine mobile number; `09…` is accepted and stored as `+639…`. */
            mobile_number: string;
            /** @description Kept in the audit log. */
            reason: string;
        };
        /**
         * EditStoreProfileRequest
         * @description The profile fields head office may correct. Hours, space, fees, wallets and the map pin stay with the owner.
         */
        EditStoreProfileRequest: {
            "Idempotency-Key": string;
            name: string;
            /** @description Street address, without the barangay and city. */
            address: string;
            barangay: string;
            city: string;
            /** @description Kept in the audit log. */
            reason: string;
        };
        /** ForgotPasswordRequest */
        ForgotPasswordRequest: {
            /** Format: email */
            email: string;
        };
        /** LoginRequest */
        LoginRequest: {
            /** Format: email */
            email: string;
            password: string;
            device_name: string;
            /**
             * @description The sign-in page the person used. An account of the other role is refused (403 ACCOUNT_ROLE_MISMATCH).
             * @enum {string}
             */
            role: "shopper" | "store_owner";
        };
        /** NotificationResource */
        NotificationResource: {
            id: number;
            booking_id: number | null;
            type: string;
            title: string;
            message: string;
            payload: unknown[] | null;
            read_at: string | null;
            created_at: string | null;
        };
        /** OpenPaymentDisputeRequest */
        OpenPaymentDisputeRequest: {
            affected_transition: components["schemas"]["PaymentTransition"];
            summary: string;
            parcel_id?: number | null;
            payment_obligation_id?: number | null;
            payment_adjustment_id?: number | null;
            /**
             * Format: binary
             * @description Maximum file size: 5120 kilobytes.
             */
            evidence?: string | null;
        };
        /**
         * ParcelContentCategory
         * @description What a parcel holds, as the shopper declares it at booking time.
         * @enum {string}
         */
        ParcelContentCategory: "documents" | "clothing_accessories" | "shoes_bags" | "electronics_gadgets" | "beauty_personal_care" | "health_supplements" | "home_kitchen" | "toys_books_hobbies" | "packaged_food_drinks" | "other";
        /** ParcelIssueResource */
        ParcelIssueResource: {
            id: number;
            parcel_id: number;
            booking_id: number;
            store_id: number;
            type: string;
            presented_reference: string | null;
            details: string;
            has_evidence: boolean;
            reported_by_user_id: number;
            created_at: string | null;
        };
        /**
         * ParcelIssueType
         * @description Delivery problems a Store Owner can report on an arriving parcel (UI spec SO-22).
         * @enum {string}
         */
        ParcelIssueType: "cod_amount_mismatch" | "wrong_recipient_or_tracking" | "too_large" | "damaged" | "courier_refused" | "unsupported_payment" | "other";
        /** ParcelResource */
        ParcelResource: {
            id: number;
            position: number;
            courier_name: string | null;
            tracking_number: string | null;
            description: string | null;
            size_category: string;
            /** @description Null only on parcels booked before categories existed. */
            content_category: string | null;
            is_cod: boolean;
            cod_amount: string;
            cod_funding_mode: string;
            digital_payment_provider: string | null;
            digital_cod_amount: string | null;
            cash_cod_amount: string | null;
            cod_conversion_rate: string | null;
            cod_conversion_fee: string | null;
            digital_expected_total: string | null;
            cash_expected_total: string | null;
            allocated_fee: string;
            is_base_fee: boolean;
            status: string;
            /** @description Pre-Scheduled only: the courier's estimated arrival window as Philippine calendar dates (Y-m-d). */
            expected_from: string | null;
            expected_until: string | null;
            reservation_expires_at: string | null;
            received_at: string | null;
            receipt_photo_available: boolean;
            claimed_at: string | null;
            expired_at: string | null;
            deferred_cod?: components["schemas"]["DeferredCodResource"];
            courier_settlement?: components["schemas"]["CourierSettlementResource"];
            /** @description The latest delivery issue the store reported, when loaded (owner booking detail). */
            latest_issue?: {
                id: number;
                type: string;
                created_at: string | null;
            } | null;
            booking?: {
                id: number;
                status: string;
                booking_type: string;
                /** @description Owner viewers only, when the shopper is loaded. */
                shopper?: {
                    id: number;
                    first_name: string;
                    last_initial: string;
                };
            };
        };
        /**
         * ParcelSize
         * @enum {string}
         */
        ParcelSize: "small" | "medium";
        /**
         * ParcelStatus
         * @enum {string}
         */
        ParcelStatus: "pending" | "received" | "claimed" | "expired";
        /** PaymentAdjustmentResource */
        PaymentAdjustmentResource: {
            id: number;
            booking_id: number;
            parcel_id: number | null;
            payment_reference_id: number | null;
            type: string;
            status: string;
            expected_amount: string | null;
            submitted_amount: string | null;
            variance_amount: string | null;
            original_cod_amount: string | null;
            revised_cod_amount: string | null;
            revised_digital_cod_amount: string | null;
            revised_cash_cod_amount: string | null;
            revised_conversion_rate: string | null;
            revised_conversion_fee: string | null;
            reason: string;
            evidence_count: number | null;
            evidence?: {
                id: number;
                submitted_by_user_id: number;
                submitted_at: string;
            }[];
            obligations?: components["schemas"]["PaymentObligationResource"][];
            proposed_at: string;
            approved_at: string | null;
            resolved_at: string | null;
        };
        /** PaymentDisputeResource */
        PaymentDisputeResource: {
            id: number;
            booking_id: number;
            parcel_id: number | null;
            payment_obligation_id: number | null;
            payment_adjustment_id: number | null;
            courier_settlement_id: number | null;
            status: string;
            affected_transition: string;
            summary: string;
            resolution_notes: string | null;
            resolution_disposition: string | null;
            evidence?: {
                id: number;
                submitted_by_user_id: number;
                submitted_at: string;
            }[];
            opened_at: string;
            resolved_at: string | null;
        };
        /**
         * PaymentMethod
         * @description Cash, GCash or Maya: the only ways money moves in AbotSari (PRODUCT.md). Every digital rule reads `digital()` rather than naming wallets.
         * @enum {string}
         */
        PaymentMethod: "cash" | "gcash" | "maya";
        /** PaymentObligationResource */
        PaymentObligationResource: {
            id: number;
            parcel_id: number | null;
            payment_adjustment_id: number | null;
            courier_settlement_id: number | null;
            type: string;
            direction: string;
            due_stage: string;
            payment_method: string | null;
            amount: string;
            currency: string;
            allocated_amount: string;
            outstanding_amount: string;
            is_satisfied: boolean;
        };
        /** PaymentReceiverInstructionsResource */
        PaymentReceiverInstructionsResource: {
            provider: string;
            account_identifier: string;
            masked_identifier: string;
            payment_instructions: string | null;
            has_private_qr: boolean;
        };
        /** PaymentReferenceResource */
        PaymentReferenceResource: {
            id: number;
            booking_id: number | null;
            purpose: string;
            payment_method: string;
            amount: string;
            expected_amount: string;
            submitted_amount: string;
            variance_amount: string;
            /** @enum {string} */
            variance_classification: "underpayment" | "overpayment" | "exact";
            currency: string;
            external_reference: string | null;
            proof_available: boolean;
            status: string;
            rejection_reason: string | null;
            submitted_at: string;
            verified_at: string | null;
            rejected_at: string | null;
            proposed_allocations?: {
                payment_obligation_id: number;
                amount: string;
                currency: string;
            }[];
            confirmed_allocations?: {
                payment_obligation_id: number;
                amount: string;
                currency: string;
                allocated_at: string;
            }[];
            related_adjustments?: {
                id: number;
                type: string;
                status: string;
                variance_amount: string | null;
            }[];
        };
        /** PaymentReferenceSummaryResource */
        PaymentReferenceSummaryResource: {
            id: number;
            payment_method: components["schemas"]["PaymentMethod"];
            status: components["schemas"]["PaymentStatus"];
            amount: string;
            expected_amount: string;
            proof_available: boolean;
            submitted_at: string;
        };
        /**
         * PaymentStatus
         * @enum {string}
         */
        PaymentStatus: "pending" | "submitted" | "cash_due" | "confirmed" | "rejected" | "superseded";
        /**
         * PaymentTransition
         * @enum {string}
         */
        PaymentTransition: "activation" | "receipt" | "refund" | "release";
        /**
         * PreviewPricingPolicyRequest
         * @description A full candidate pricing policy (every field, never a patch), validated against
         *     ABOTSARI_PRICING_MODEL.md 4.2. The hard limits are code constants, not policy fields.
         */
        PreviewPricingPolicyRequest: {
            small_fee_min: number;
            small_fee_max: number;
            small_fee_default: number;
            medium_fee_min: number;
            medium_fee_max: number;
            medium_fee_default: number;
            conversion_rate_min: number;
            conversion_rate_max: number;
            conversion_rate_default: number;
            deferred_premium_rate_min: number;
            deferred_premium_rate_max: number;
            deferred_premium_rate_default: number;
            welcome_credits: number;
        };
        /** PricingPolicyPreviewResource */
        PricingPolicyPreviewResource: {
            stores_affected: number;
            per_field: {
                small_parcel_fee: number;
                medium_parcel_fee: number;
                cod_conversion_rate: number;
                deferred_cod_premium_rate: number;
            };
        };
        /** PricingPolicyResource */
        PricingPolicyResource: {
            version: number;
            small_fee_min: string;
            small_fee_max: string;
            small_fee_default: string;
            medium_fee_min: string;
            medium_fee_max: string;
            medium_fee_default: string;
            conversion_rate_min: string;
            conversion_rate_max: string;
            conversion_rate_default: string;
            deferred_premium_rate_min: string;
            deferred_premium_rate_max: string;
            deferred_premium_rate_default: string;
        };
        /** ProposeActualCodAdjustmentRequest */
        ProposeActualCodAdjustmentRequest: {
            actual_cod_amount: number;
            revised_digital_cod_amount: number;
            revised_cash_cod_amount: number;
            reason: string;
            /**
             * Format: binary
             * @description Maximum file size: 5120 kilobytes.
             */
            evidence?: string | null;
        };
        /** PublicRatingResource */
        PublicRatingResource: {
            id: number;
            score: number;
            comment: string | null;
            created_at: string | null;
            updated_at: string | null;
        };
        /** PublicStoreResource */
        PublicStoreResource: {
            id: number;
            name: string;
            address: string;
            barangay: string;
            city: string;
            latitude: number;
            longitude: number;
            description: string | null;
            distance_km: number | null;
            small_parcel_fee?: string;
            medium_parcel_fee?: string;
            payment_methods?: string[];
            cod_options?: {
                digital_prefunding_enabled: boolean;
                supported_digital_providers: string[];
                effective_conversion_rate: string;
                max_digital_cod_amount: string;
                mixed_funding_enabled: boolean;
                deferred_cod_enabled: boolean;
                max_deferred_cod_amount: string;
                deferred_cod_premium_rate: string;
            };
            operating_hours?: {
                weekday: number;
                is_closed: boolean;
                opens_at: string | null;
                closes_at: string | null;
            }[];
            ratings: {
                average: number | null;
                count: number;
            };
            /** @description Fetch the image itself from GET /stores/{store}/photo. */
            has_photo: boolean;
            is_bookable: boolean;
            unavailable_reasons: string[];
            /** @description Which of walk_in / pre_scheduled / on_demand this store's payment setup serves. */
            booking_types: string[];
        };
        /** RatingResource */
        RatingResource: {
            id: number;
            booking_id: number;
            score: number;
            comment: string | null;
            shopper?: {
                first_name: string;
                last_initial: string;
            };
            created_at: string | null;
            updated_at: string | null;
            /** @description When the shopper's edit window closes (`created_at` plus the configured edit days). */
            editable_until: string;
        };
        /** ReasonRequest */
        ReasonRequest: {
            reason: string;
        };
        /** ReceiveParcelRequest */
        ReceiveParcelRequest: {
            /**
             * Format: binary
             * @description Maximum file size: 5120 kilobytes.
             */
            receipt_photo: string;
        };
        /** RecordRefundRequest */
        RecordRefundRequest: {
            payment_method: components["schemas"]["PaymentMethod"];
            external_reference?: string | null;
            /**
             * Format: binary
             * @description Maximum file size: 5120 kilobytes.
             */
            proof?: string | null;
            allocations: {
                payment_obligation_id: number;
                amount: number;
            }[];
        };
        /** RegisterDeviceRequest */
        RegisterDeviceRequest: {
            /** @enum {string} */
            platform: "android" | "ios";
            push_token: string;
            label?: string | null;
        };
        /**
         * RegisterRequest
         * @description Registration payload. Clients must omit role because each endpoint assigns its canonical role.
         */
        RegisterRequest: {
            first_name: string;
            last_name: string;
            /** Format: email */
            email: string;
            mobile_number: string;
            password: string;
            device_name: string;
            password_confirmation: string;
        };
        /** ReimbursementReferenceRequest */
        ReimbursementReferenceRequest: {
            /** @enum {string} */
            payment_method: "gcash" | "maya";
            external_reference: string;
            /**
             * Format: binary
             * @description Maximum file size: 5120 kilobytes.
             */
            proof?: string | null;
        };
        /** RejectPaymentReferenceRequest */
        RejectPaymentReferenceRequest: {
            reason: string;
        };
        /** ReplaceReceiptPhotoRequest */
        ReplaceReceiptPhotoRequest: {
            /**
             * Format: binary
             * @description Maximum file size: 5120 kilobytes.
             */
            receipt_photo: string;
        };
        /**
         * ReportAudience
         * @description Who a report is written for. Partner and Investor reports never carry the audit extract; Investor reports also leave out the store-by-store table and never show store names.
         * @enum {string}
         */
        ReportAudience: "internal" | "partner" | "investor";
        /**
         * ReportFrequency
         * @description How often a scheduled report repeats; each run covers the previous full week, month or quarter.
         * @enum {string}
         */
        ReportFrequency: "weekly" | "monthly" | "quarterly";
        /** ReportParcelIssueRequest */
        ReportParcelIssueRequest: {
            type: components["schemas"]["ParcelIssueType"];
            /** @description The reference printed on the parcel the courier presented, when it differs from the booking. */
            presented_reference?: string | null;
            details: string;
            /**
             * Format: binary
             * @description Maximum file size: 5120 kilobytes.
             */
            evidence?: string | null;
        };
        /** RequestStoreApplicationChangesRequest */
        RequestStoreApplicationChangesRequest: {
            "Idempotency-Key": string;
            reason: string;
            document_ids: number[];
        };
        /** ResetPasswordRequest */
        ResetPasswordRequest: {
            /** Format: email */
            email: string;
            token: string;
            password: string;
            password_confirmation: string;
        };
        /** ResolvePaymentDisputeRequest */
        ResolvePaymentDisputeRequest: {
            resolution_notes: string;
            disposition: components["schemas"]["DisputeResolutionDisposition"];
        };
        /** SavePricingPolicyRequest */
        SavePricingPolicyRequest: {
            small_fee_min: number;
            small_fee_max: number;
            small_fee_default: number;
            medium_fee_min: number;
            medium_fee_max: number;
            medium_fee_default: number;
            conversion_rate_min: number;
            conversion_rate_max: number;
            conversion_rate_default: number;
            deferred_premium_rate_min: number;
            deferred_premium_rate_max: number;
            deferred_premium_rate_default: number;
            welcome_credits: number;
            reason: string;
        };
        /**
         * SaveReportPinRequest
         * @description Pins an Analytics chapter or finding to your reports, with the filters it was showing and an optional note.
         */
        SaveReportPinRequest: {
            "Idempotency-Key": string;
            /** @enum {string} */
            section: "key_numbers" | "findings" | "booking_demand" | "booking_heatmap" | "demand_calendar" | "booking_funnel" | "booking_outcomes" | "network_growth" | "parcel_space" | "store_league" | "area_map" | "service_quality" | "money_overview" | "money_flows" | "credit_sales" | "deferred_cod";
            label: string;
            scope?: {
                /** @enum {string|null} */
                level?: "region" | "province" | "city" | "barangay" | null;
                area?: string | null;
                store_status?: string | null;
                /** @enum {string|null} */
                shopper_status?: "all" | "active" | null;
                types?: string | null;
            };
            note?: {
                headline?: string | null;
                why?: string | null;
                recommendation?: string | null;
            };
            /**
             * @description For a finding: which one the note is about (near_full, unanswered_on_demand, shoppers_outgrowing_stores, fastest_growing_type, low_credit).
             * @enum {string|null}
             */
            finding?: "near_full" | "unanswered_on_demand" | "shoppers_outgrowing_stores" | "fastest_growing_type" | "low_credit" | null;
        };
        /**
         * SaveReportScheduleRequest
         * @description Repeats a report: weekly on a weekday (1 Monday to 7 Sunday) or monthly and quarterly on a day of
         *     the month (1 to 28), at a Manila time, each run covering the previous full week, month or quarter.
         *     Recipients are active administrators; they get an email with a link, never the file.
         */
        SaveReportScheduleRequest: {
            "Idempotency-Key": string;
            report_id: number;
            frequency: components["schemas"]["ReportFrequency"];
            day: number;
            time: string;
            recipients: number[];
            active?: boolean;
        };
        /** ShopperOperationRequest */
        ShopperOperationRequest: {
            /** @enum {string} */
            scope: "booking.create" | "payment.booking.submit" | "booking.cancel";
            key: string;
        };
        /** ShopperOperationResource */
        ShopperOperationResource: {
            status: string;
            booking_id: number | null;
            payment_reference_id: number | null;
        };
        /** StoreApplicationResource */
        StoreApplicationResource: {
            id: number;
            name: string;
            address: string;
            barangay: string;
            city: string;
            latitude: number;
            longitude: number;
            description: string | null;
            status: string;
            remarks: string | null;
            submitted_at: string | null;
            reviewed_at: string | null;
            required_document_types: unknown[];
            missing_document_types: unknown[];
            documents?: {
                id: number;
                document_type: string;
                review_status: string;
                review_reason: string | null;
                expires_on: string | null;
                original_name: string;
                mime_type: string;
                size_bytes: number;
                checksum_sha256: string | null;
                uploaded_at: string | null;
            }[];
            allowed_actions: [
                "update",
                "upload_document",
                "delete_document",
                "submit"
            ] | [
                "withdraw"
            ] | string[];
            welcome_credits: number;
            created_at: string | null;
            updated_at: string | null;
        };
        /** StoreAvailabilityResource */
        StoreAvailabilityResource: {
            store_id: number;
            is_bookable: boolean;
            unavailable_reasons: string[];
            cod_options?: {
                digital_prefunding_enabled: string;
                supported_digital_providers: string[];
                effective_conversion_rate: string;
                max_digital_cod_amount: string;
                mixed_funding_enabled: string;
                deferred_cod_enabled: boolean;
                max_deferred_cod_amount: string;
                deferred_cod_premium_rate: string;
            };
        };
        /**
         * StoreCreditPurchaseRequest
         * @description The owner only picks a plan; how they pay is chosen on the PayMongo checkout page.
         */
        StoreCreditPurchaseRequest: {
            "Idempotency-Key": string;
            credit_plan_id: number;
            pin?: string;
            otp?: string;
            password?: string;
            wallet_secret?: string;
            credentials?: string;
        };
        /** StoreDocumentRequest */
        StoreDocumentRequest: {
            document_type: components["schemas"]["DocumentType"];
            /**
             * Format: binary
             * @description Required binary image. Accepted formats: JPG/JPEG (image/jpeg), PNG (image/png), and WebP (image/webp). Maximum size: 5 MiB (5,242,880 bytes).
             */
            document: string;
            /** Format: date-time */
            expires_on?: string | null;
        };
        /** StoreOwnerStoreResource */
        StoreOwnerStoreResource: {
            id: number;
            name: string;
            description: string | null;
            address: string;
            barangay: string;
            city: string;
            latitude: number;
            longitude: number;
            application_status: string;
            listing_status: string;
            has_photo: boolean;
        };
        /** StoreRatingRequest */
        StoreRatingRequest: {
            score: number;
            comment?: string | null;
        };
        /** StoreSettingsResource */
        StoreSettingsResource: {
            small_parcel_fee: string;
            medium_parcel_fee: string;
            max_parcel_capacity: number;
            current_parcel_count: number;
            reserved_parcel_count: number;
            deferred_cod_enabled: boolean;
            max_deferred_cod_amount: string;
            deferred_cod_premium_rate: string;
            digital_cod_prefunding_enabled: boolean;
            cod_conversion_enabled: boolean;
            cod_conversion_rate: string;
            max_digital_cod_amount: string;
            mixed_cod_funding_enabled: boolean;
            operating_hours: {
                weekday: number;
                is_closed: boolean;
                opens_at: string | null;
                closes_at: string | null;
            }[];
            payment_methods: {
                method: string;
                is_enabled: boolean;
                account_identifier: string | null;
                instructions: string | null;
            }[];
            /** @description Null until the owner opens the store from setup; shoppers cannot find it before then. */
            setup_completed_at: string | null;
        };
        /** SubmitPaymentReferenceRequest */
        SubmitPaymentReferenceRequest: {
            external_reference?: string | null;
            /**
             * Format: binary
             * @description Maximum file size: 5120 kilobytes.
             */
            proof?: string | null;
            payment_method?: components["schemas"]["PaymentMethod"] | null;
            submitted_amount?: string | (number | null);
            allocations?: {
                payment_obligation_id: number;
                amount: string | number;
            }[] | null;
        };
        /** TransactionResource */
        TransactionResource: {
            id: number;
            booking_type: string;
            status: string;
            service_fee: string;
            currency: string;
            payment: {
                method: string;
                status: string;
            };
            parcels?: components["schemas"]["ParcelResource"][];
            parcel_summary?: {
                total: number;
                received: number;
                claimed: number;
                expired: number;
            };
            fee_breakdown?: {
                combined_service_fee: string;
                line_items: {
                    parcel_id: number;
                    allocated_fee: string;
                    is_base_fee: boolean;
                }[];
            };
            store?: {
                id: number;
                name: string;
            };
            /** @description Owner viewers only: first name and last initial. */
            shopper?: {
                id: number;
                first_name: string;
                last_initial: string;
            };
            /** @description Completed, paid bookings, owner viewers only: service fee plus the COD conversion fees the store kept. */
            earned?: {
                service_fee: string;
                cod_conversion_fee: string;
                total: string;
            };
            completed_at: string | null;
            terminal_at: string | null;
            created_at: string | null;
        };
        /** UpdateCreditPlanRequest */
        UpdateCreditPlanRequest: {
            code?: string;
            name?: string;
            parcel_credits?: number;
            price?: number;
            /** @enum {string} */
            currency?: "PHP";
            is_active?: string;
        };
        /** UpdateProfileRequest */
        UpdateProfileRequest: {
            first_name: string;
            last_name: string;
            mobile_number: string;
        };
        /**
         * UpdateReportRequest
         * @description Saves a draft as it is edited: the settings sent replace the old ones whole, so a repeated save changes nothing.
         */
        UpdateReportRequest: {
            title?: string;
            /** @description The builder step the admin is on: 1 Purpose, 2 Scope, 3 Content, 4 Review. */
            step?: number;
            definition?: {
                period?: {
                    /** @enum {string} */
                    preset?: "this_month" | "last_month" | "last_quarter" | "last_week" | "custom";
                    /** Format: date */
                    from?: string | null;
                    /** Format: date */
                    to?: string | null;
                };
                compare?: boolean;
                area?: {
                    /** @enum {string} */
                    level?: "region" | "province" | "city" | "barangay";
                    code?: string;
                } | null;
                audience?: components["schemas"]["ReportAudience"];
                show_store_names?: boolean;
                confidential?: boolean;
                sections?: {
                    /** @enum {string} */
                    key?: "cover" | "contents" | "key_numbers" | "at_a_glance" | "findings" | "period_compare" | "booking_demand" | "booking_heatmap" | "demand_calendar" | "booking_funnel" | "booking_outcomes" | "network_growth" | "parcel_space" | "store_league" | "area_map" | "service_quality" | "money_overview" | "money_flows" | "credit_sales" | "deferred_cod" | "audit_extract" | "methodology";
                    on?: boolean;
                    /** @enum {string|null} */
                    format?: "chart" | "table" | "both" | null;
                    label?: string | null;
                    note?: {
                        headline?: string | null;
                        why?: string | null;
                        recommendation?: string | null;
                    } | null;
                    finding_notes?: {
                        headline?: string | null;
                        why?: string | null;
                        recommendation?: string | null;
                        /** @enum {string} */
                        finding?: "near_full" | "unanswered_on_demand" | "shoppers_outgrowing_stores" | "fastest_growing_type" | "low_credit";
                    }[] | null;
                    scope?: {
                        /** @enum {string|null} */
                        level?: "region" | "province" | "city" | "barangay" | null;
                        area?: string | null;
                        store_status?: string | null;
                        /** @enum {string|null} */
                        shopper_status?: "all" | "active" | null;
                        types?: string | null;
                    } | null;
                }[];
            };
        };
        /** UpdateStoreApplicationRequest */
        UpdateStoreApplicationRequest: {
            name?: string;
            address?: string;
            barangay?: string;
            city?: string;
            latitude?: number;
            longitude?: number;
            description?: string | null;
        };
        /** UpdateStorePhotoRequest */
        UpdateStorePhotoRequest: {
            /**
             * Format: binary
             * @description Required binary image. Accepted formats: JPG/JPEG (image/jpeg), PNG (image/png), and WebP (image/webp). Maximum size: 5 MiB (5,242,880 bytes).
             */
            photo: string;
        };
        /** UpdateStoreProfileRequest */
        UpdateStoreProfileRequest: {
            name?: string;
            description?: string | null;
            address?: string;
            barangay?: string;
            city?: string;
            latitude?: string;
            longitude?: string;
            store_owner_profile_id?: string;
            application_status?: string;
            listing_status?: string;
        };
        /** UpdateStoreSettingsRequest */
        UpdateStoreSettingsRequest: {
            small_parcel_fee: number;
            medium_parcel_fee: number;
            max_parcel_capacity: number;
            deferred_cod_enabled: boolean;
            max_deferred_cod_amount: number;
            deferred_cod_premium_rate: number;
            digital_cod_prefunding_enabled: boolean;
            cod_conversion_enabled: boolean;
            cod_conversion_rate: number;
            max_digital_cod_amount: number;
            mixed_cod_funding_enabled: boolean;
            operating_hours: {
                weekday: number;
                is_closed: boolean;
                opens_at?: string | null;
                closes_at?: string | null;
            }[];
            /** @description Cash always, plus any e-wallets the owner added; a wallet left out is removed. */
            payment_methods: {
                method: components["schemas"]["PaymentMethod"];
                is_enabled: boolean;
                account_identifier?: string | null;
                instructions?: string | null;
            }[];
        };
        /** UserResource */
        UserResource: {
            id: number;
            name: string;
            first_name: string;
            last_name: string;
            email: string;
            /** Format: date-time */
            email_verified_at: string | null;
            email_verified: boolean;
            mobile_number: string | null;
            role: components["schemas"]["UserRole"];
            is_active: boolean;
            /** @description `display_name` is how stores see this shopper: first name and last initial, as on bookings and ratings. */
            shopper_profile?: {
                id: number;
                default_address: string | null;
                display_name: string;
            };
            store_owner_profile?: {
                id: number;
                welcome_credits: number;
            };
            administrator_profile?: {
                id: number;
                mfa_required: boolean;
            };
        };
        /**
         * UserRole
         * @enum {string}
         */
        UserRole: "shopper" | "store_owner" | "administrator";
        /** VerifyAdminOtpRequest */
        VerifyAdminOtpRequest: {
            /** Format: uuid */
            challenge_id: string;
            otp: string;
            device_name: string;
        };
        /** VerifyClaimRequest */
        VerifyClaimRequest: {
            qr_payload: string;
        };
        /** VerifyContactRequest */
        VerifyContactRequest: {
            code: string;
        };
    };
    responses: {
        /** @description Validation error */
        ValidationException: {
            headers: {
                [name: string]: unknown;
            };
            content: {
                "application/json": {
                    /** @description Errors overview. */
                    message: string;
                    /** @description A detailed description of each field that failed validation. */
                    errors: {
                        [key: string]: string[];
                    };
                };
            };
        };
        /** @description Unauthenticated */
        AuthenticationException: {
            headers: {
                [name: string]: unknown;
            };
            content: {
                "application/json": {
                    /** @description Error overview. */
                    message: string;
                };
            };
        };
        /** @description Authorization error */
        AuthorizationException: {
            headers: {
                [name: string]: unknown;
            };
            content: {
                "application/json": {
                    /** @description Error overview. */
                    message: string;
                };
            };
        };
        /** @description Not found */
        ModelNotFoundException: {
            headers: {
                [name: string]: unknown;
            };
            content: {
                "application/json": {
                    /** @description Error overview. */
                    message: string;
                };
            };
        };
    };
    parameters: never;
    requestBodies: never;
    headers: never;
    pathItems: never;
}
export type $defs = Record<string, never>;
export interface operations {
    "account.show": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description `UserResource` */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        data: components["schemas"]["UserResource"];
                    };
                };
            };
            401: components["responses"]["AuthenticationException"];
        };
    };
    "account.update": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["UpdateProfileRequest"];
            };
        };
        responses: {
            /** @description `UserResource` */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        data: components["schemas"]["UserResource"];
                    };
                };
            };
            401: components["responses"]["AuthenticationException"];
            403: components["responses"]["AuthorizationException"];
            422: components["responses"]["ValidationException"];
        };
    };
    "account.deactivate": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        /** @constant */
                        message: "Account deactivated.";
                    };
                };
            };
            401: components["responses"]["AuthenticationException"];
            /** @description Something still needs the account. `reasons` names each blocker: non_terminal_bookings, held_parcels, unpaid_payments or deferred_cod for a shopper. */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        message: string;
                        errors: {
                            domain: string[];
                            reasons: string[];
                        };
                    };
                };
            };
        };
    };
    "account.device": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["RegisterDeviceRequest"];
            };
        };
        responses: {
            /** @description `DeviceResource` */
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        data: components["schemas"]["DeviceResource"];
                    };
                };
            };
            401: components["responses"]["AuthenticationException"];
            403: components["responses"]["AuthorizationException"];
            /** @description The device ownership lock is currently held by registration or dispatch. */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        message: string;
                        errors: {
                            domain: string[];
                        };
                    };
                };
            };
            422: components["responses"]["ValidationException"];
        };
    };
    "account.destroyDevice": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                device: number;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        /** @constant */
                        message: "Device removed.";
                    };
                };
            };
            401: components["responses"]["AuthenticationException"];
        };
    };
    "accountOversight.index": {
        parameters: {
            query?: {
                per_page?: number;
                page?: number;
                role?: components["schemas"]["UserRole"];
                /** @description `cod_overdue`: shoppers whose Deferred COD repayment date has passed. */
                filter?: "all" | "active" | "not_verified" | "deactivated" | "cod_overdue";
                /** @description Part of the name or email. */
                search?: string;
                /** @description Defaults to `newest` (latest sign-up first). */
                sort?: "newest" | "oldest" | "name" | "-name";
                /** @description Account ids joined by commas, to export only the picked rows. */
                ids?: string;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Paginated set of `AdminAccountResource` */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        data: components["schemas"]["AdminAccountResource"][];
                        links: {
                            first: string | null;
                            last: string | null;
                            prev: string | null;
                            next: string | null;
                        };
                        meta: {
                            current_page: number;
                            from: number | null;
                            last_page: number;
                            /** @description Generated paginator links. */
                            links: {
                                url: string | null;
                                label: string;
                                active: boolean;
                            }[];
                            /** @description Base path for paginator generated URLs. */
                            path: string | null;
                            /** @description Number of items shown per page. */
                            per_page: number;
                            /** @description Number of the last item in the slice. */
                            to: number | null;
                            /** @description Total number of items being paginated. */
                            total: number;
                        };
                    };
                };
            };
            401: components["responses"]["AuthenticationException"];
            422: components["responses"]["ValidationException"];
        };
    };
    "accountOversight.counts": {
        parameters: {
            query?: {
                role?: components["schemas"]["UserRole"];
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        data: {
                            all: number;
                            active: number;
                            not_verified: number;
                            deactivated: number;
                            cod_overdue: {
                                count: number;
                                amount: string;
                            };
                        };
                    };
                };
            };
            401: components["responses"]["AuthenticationException"];
            422: components["responses"]["ValidationException"];
        };
    };
    "accountOversight.export": {
        parameters: {
            query?: {
                per_page?: number;
                page?: number;
                role?: components["schemas"]["UserRole"];
                /** @description `cod_overdue`: shoppers whose Deferred COD repayment date has passed. */
                filter?: "all" | "active" | "not_verified" | "deactivated" | "cod_overdue";
                /** @description Part of the name or email. */
                search?: string;
                /** @description Defaults to `newest` (latest sign-up first). */
                sort?: "newest" | "oldest" | "name" | "-name";
                /** @description Account ids joined by commas, to export only the picked rows. */
                ids?: string;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Excel sheet of the filtered accounts. */
            200: {
                headers: {
                    /** @example attachment */
                    "Content-Disposition": string;
                    [name: string]: unknown;
                };
                content: {
                    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": string;
                };
            };
            401: components["responses"]["AuthenticationException"];
            422: components["responses"]["ValidationException"];
        };
    };
    "accountOversight.show": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                /** @description The account ID */
                account: number;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description `AdminAccountResource` */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        data: components["schemas"]["AdminAccountResource"] & Record<string, never>;
                    };
                };
            };
            401: components["responses"]["AuthenticationException"];
            404: components["responses"]["ModelNotFoundException"];
        };
    };
    "accountOversight.update": {
        parameters: {
            query?: never;
            header: {
                /** @description Unique key for safely replaying this change. */
                "Idempotency-Key": string;
            };
            path: {
                /** @description The account ID */
                account: number;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["EditAccountProfileRequest"];
            };
        };
        responses: {
            /** @description `AdminAccountResource` */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        data: components["schemas"]["AdminAccountResource"] & Record<string, never>;
                    };
                };
            };
            401: components["responses"]["AuthenticationException"];
            404: components["responses"]["ModelNotFoundException"];
            422: components["responses"]["ValidationException"];
        };
    };
    "accountOversight.deactivate": {
        parameters: {
            query?: never;
            header: {
                /** @description Unique key for safely replaying this state change. */
                "Idempotency-Key": string;
            };
            path: {
                /** @description The account ID */
                account: number;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["AdminReasonRequest"];
            };
        };
        responses: {
            /** @description `AdminAccountResource` */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        data: components["schemas"]["AdminAccountResource"] & Record<string, never>;
                    };
                };
            };
            401: components["responses"]["AuthenticationException"];
            404: components["responses"]["ModelNotFoundException"];
            /** @description Something still needs the account. `reasons` names each blocker: non_terminal_bookings, held_parcels, unpaid_payments or deferred_cod for a shopper; active_bookings, held_parcels, payment_reviews, deferred_cod, credit_purchases or pending_application for a store owner. */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        message: string;
                        errors: {
                            domain: string[];
                            reasons: string[];
                        };
                    };
                };
            };
            422: components["responses"]["ValidationException"];
        };
    };
    "accountOversight.reactivate": {
        parameters: {
            query?: never;
            header: {
                /** @description Unique key for safely replaying this state change. */
                "Idempotency-Key": string;
            };
            path: {
                /** @description The account ID */
                account: number;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["AdminReasonRequest"];
            };
        };
        responses: {
            /** @description `AdminAccountResource` */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        data: components["schemas"]["AdminAccountResource"] & Record<string, never>;
                    };
                };
            };
            401: components["responses"]["AuthenticationException"];
            404: components["responses"]["ModelNotFoundException"];
            422: components["responses"]["ValidationException"];
        };
    };
    "adminAuth.login": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["AdminLoginRequest"];
            };
        };
        responses: {
            202: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        data: {
                            challenge_id: string;
                            expires_at: string;
                        };
                    };
                };
            };
            422: components["responses"]["ValidationException"];
            /** @description Too many sign-in attempts; the Retry-After header gives the wait in seconds. */
            429: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": string;
                };
            };
        };
    };
    "adminAuth.verifyOtp": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["VerifyAdminOtpRequest"];
            };
        };
        responses: {
            /** @description `UserResource` */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        data: components["schemas"]["UserResource"];
                        token: string;
                        expires_at: string;
                    };
                };
            };
            422: components["responses"]["ValidationException"];
            /** @description Too many code attempts; the Retry-After header gives the wait in seconds. */
            429: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": string;
                };
            };
        };
    };
    "adminAuth.logout": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        /** @constant */
                        message: "Administrator session ended.";
                    };
                };
            };
            401: components["responses"]["AuthenticationException"];
        };
    };
    "adminAuth.me": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description `UserResource` */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        data: components["schemas"]["UserResource"] & Record<string, never>;
                    };
                };
            };
            401: components["responses"]["AuthenticationException"];
        };
    };
    "admin.alert": {
        parameters: {
            query?: {
                per_page?: number;
                page?: number;
                status?: string;
                /** @description Audit lists: whose events (system means no actor). */
                role?: "administrator" | "store_owner" | "shopper" | "system";
                /** @description Audit lists: comma-separated action prefixes, any of which may match. */
                type?: string;
                /** @description Audit lists: refused means anything but success (failure, failed, refused). */
                outcome?: "success" | "refused";
                store_id?: number;
                user_id?: number;
                search?: string;
                from?: string;
                to?: string;
                sort?: "newest" | "oldest" | "name" | "-name" | "status" | "-status";
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Paginated set of `AdminAlertResource` */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        data: components["schemas"]["AdminAlertResource"][];
                        links: {
                            first: string | null;
                            last: string | null;
                            prev: string | null;
                            next: string | null;
                        };
                        meta: {
                            current_page: number;
                            from: number | null;
                            last_page: number;
                            /** @description Generated paginator links. */
                            links: {
                                url: string | null;
                                label: string;
                                active: boolean;
                            }[];
                            /** @description Base path for paginator generated URLs. */
                            path: string | null;
                            /** @description Number of items shown per page. */
                            per_page: number;
                            /** @description Number of the last item in the slice. */
                            to: number | null;
                            /** @description Total number of items being paginated. */
                            total: number;
                        };
                    };
                };
            };
            401: components["responses"]["AuthenticationException"];
            422: components["responses"]["ValidationException"];
        };
    };
    "analytics.overview": {
        parameters: {
            query: {
                from: string;
                to: string;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        data: {
                            range: {
                                from: string;
                                to: string;
                            };
                            accounts: number;
                            active_accounts: number;
                            shoppers: number;
                            new_shoppers: number;
                            shoppers_by_day: {
                                [key: string]: number;
                            };
                            stores: number;
                            active_store_listings: number;
                            approved_stores: number;
                            listed_stores: number;
                            new_stores: number;
                            stores_by_day: {
                                [key: string]: number;
                            };
                            bookings: number;
                            parcels: number;
                            completed_bookings: number;
                            claimed_parcels: number;
                            expired_parcels: number;
                        };
                    };
                };
            };
            401: components["responses"]["AuthenticationException"];
            422: components["responses"]["ValidationException"];
        };
    };
    "analytics.bookings": {
        parameters: {
            query: {
                from: string;
                to: string;
                /** @description The level of `area`: region, province (NCR: district), city (or town) or barangay. Sent with `area`. */
                level?: "region" | "province" | "city" | "barangay" | null;
                /** @description A PSGC code at `level`; leave both out for the whole network. */
                area?: string | null;
                /** @description Comma list of listed, not_listed, low_credit, near_full; a store matching any of them counts. */
                store_status?: string;
                /** @description `active` counts only bookings by shoppers whose accounts are active. */
                shopper_status?: "all" | "active";
                /** @description Comma list of booking types: walk_in, pre_scheduled, on_demand. */
                types?: string;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        data: {
                            range: {
                                from: string;
                                to: string;
                            };
                            previous_range: {
                                from: string;
                                to: string;
                            };
                            total: number;
                            previous_total: number;
                            network_total: number;
                            by_type: {
                                [key: string]: number;
                            };
                            previous_by_type: {
                                [key: string]: number;
                            };
                            by_status: {
                                [key: string]: number;
                            };
                            by_day: {
                                [key: string]: number;
                            };
                            previous_by_day: {
                                [key: string]: number;
                            };
                            by_day_by_type: {
                                [key: string]: {
                                    walk_in: number;
                                    pre_scheduled: number;
                                    on_demand: number;
                                };
                            };
                            by_weekday_by_type: {
                                weekday: number;
                                walk_in: number;
                                pre_scheduled: number;
                                on_demand: number;
                            }[];
                            funnel: {
                                requested: number;
                                answered: number;
                                accepted: number;
                                paid: number;
                                picked_up: number;
                                not_answered: {
                                    expired: number;
                                    waiting: number;
                                    other: number;
                                };
                                declined: number;
                                unpaid: {
                                    waiting_payment: number;
                                    cancelled: number;
                                };
                                after_paid: {
                                    active: number;
                                    not_picked_up: number;
                                };
                            };
                            by_area: {
                                [key: string]: {
                                    bookings: number;
                                    previous: number;
                                };
                            };
                            top_stores: {
                                id: number;
                                name: string;
                                barangay: string | null;
                                city: string | null;
                                bookings: number;
                                previous_bookings: number;
                            }[];
                        };
                    };
                };
            };
            401: components["responses"]["AuthenticationException"];
            422: components["responses"]["ValidationException"];
        };
    };
    "analytics.stores": {
        parameters: {
            query: {
                from: string;
                to: string;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        data: {
                            range: {
                                from: string;
                                to: string;
                            };
                            by_application_status: {
                                [key: string]: number;
                            };
                            by_listing_status: {
                                [key: string]: number;
                            };
                            capacity: {
                                maximum: number;
                                reserved: number;
                                held: number;
                            };
                            network_capacity: {
                                maximum: number;
                                reserved: number;
                                held: number;
                            };
                            near_full_stores: number;
                            busiest: {
                                id: number;
                                name: string;
                                barangay: string;
                                city: string;
                                bookings: number;
                            }[];
                            average_rating: number | null;
                        };
                    };
                };
            };
            401: components["responses"]["AuthenticationException"];
            422: components["responses"]["ValidationException"];
        };
    };
    "analytics.money": {
        parameters: {
            query: {
                from: string;
                to: string;
                /** @description The level of `area`: region, province (NCR: district), city (or town) or barangay. Sent with `area`. */
                level?: "region" | "province" | "city" | "barangay" | null;
                /** @description A PSGC code at `level`; leave both out for the whole network. */
                area?: string | null;
                /** @description Comma list of listed, not_listed, low_credit, near_full; a store matching any of them counts. */
                store_status?: string;
                /** @description `active` counts only bookings by shoppers whose accounts are active. */
                shopper_status?: "all" | "active";
                /** @description Comma list of booking types: walk_in, pre_scheduled, on_demand. */
                types?: string;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        data: {
                            range: {
                                from: string;
                                to: string;
                            };
                            currency: string;
                            credit_sales: {
                                total: string;
                                previous_total: string;
                                purchases: number;
                                by_day: {
                                    [key: string]: string;
                                };
                                by_day_by_plan: {
                                    [key: string]: {
                                        [key: string]: string;
                                    };
                                };
                                by_plan: {
                                    code: string;
                                    name: string;
                                    purchases: number;
                                    total: string;
                                }[];
                            };
                            store_fees: {
                                total: string;
                                service_fee: string;
                                cod_conversion_fee: string;
                                bookings: number;
                                by_day: {
                                    [key: string]: string;
                                };
                            };
                            cod_handled: {
                                total: string;
                                parcels: number;
                                by_day: {
                                    [key: string]: string;
                                };
                            };
                            deferred_cod: {
                                not_yet_due: string;
                                overdue: string;
                                defaulted: string;
                                shoppers_late: number;
                            };
                        };
                    };
                };
            };
            401: components["responses"]["AuthenticationException"];
            422: components["responses"]["ValidationException"];
        };
    };
    "analytics.regions": {
        parameters: {
            query: {
                from: string;
                to: string;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        data: {
                            range: {
                                from: string;
                                to: string;
                            };
                            regions: {
                                code: string;
                                name: string;
                                stores: number;
                                listed_stores: number;
                                bookings: number;
                            }[];
                            unplaced_stores: number;
                        };
                    };
                };
            };
            401: components["responses"]["AuthenticationException"];
            422: components["responses"]["ValidationException"];
        };
    };
    "analytics.areas": {
        parameters: {
            query: {
                from: string;
                to: string;
                /** @description The level of `area`: region, province (NCR: district), city (or town) or barangay. Sent with `area`. */
                level?: "region" | "province" | "city" | "barangay" | null;
                /** @description A PSGC code at `level`; leave both out for the whole network. */
                area?: string | null;
                /** @description Comma list of listed, not_listed, low_credit, near_full; a store matching any of them counts. */
                store_status?: string;
                /** @description `active` counts only bookings by shoppers whose accounts are active. */
                shopper_status?: "all" | "active";
                /** @description Comma list of booking types: walk_in, pre_scheduled, on_demand. */
                types?: string;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        data: {
                            range: {
                                from: string;
                                to: string;
                            };
                            previous_range: {
                                from: string;
                                to: string;
                            };
                            scope: {
                                level: string;
                                code: string | null;
                                name: string;
                                path: {
                                    level: string;
                                    code: string;
                                    name: string;
                                }[];
                            };
                            child_level: string;
                            totals: {
                                stores: number;
                                listed_stores: number;
                                matching_stores: number;
                                by_status: {
                                    listed: number;
                                    not_listed: number;
                                    low_credit: number;
                                    near_full: number;
                                };
                                booked_shoppers: number;
                                previous_booked_shoppers: number;
                                credit_sales: string;
                                previous_credit_sales: string;
                                space: {
                                    maximum: number;
                                    reserved: number;
                                    held: number;
                                };
                            };
                            network: {
                                stores: number;
                                booked_shoppers: number;
                                credit_sales: string;
                            };
                            children: {
                                code: string;
                                name: string;
                                stores: number;
                                listed_stores: number;
                                matching_stores: number;
                                booked_shoppers: number;
                                previous_booked_shoppers: number;
                                credit_sales: string;
                            }[];
                            stores: {
                                id: number;
                                name: string;
                                latitude: number;
                                longitude: number;
                                listed: boolean;
                                low_credit: boolean;
                                near_full: boolean;
                                matches: boolean;
                                credits_available: number;
                                bookings: number;
                            }[];
                            unplaced_stores: number;
                        };
                    };
                };
            };
            401: components["responses"]["AuthenticationException"];
            422: components["responses"]["ValidationException"];
        };
    };
    "analytics.space": {
        parameters: {
            query: {
                from: string;
                to: string;
                /** @description The level of `area`: region, province (NCR: district), city (or town) or barangay. Sent with `area`. */
                level?: "region" | "province" | "city" | "barangay" | null;
                /** @description A PSGC code at `level`; leave both out for the whole network. */
                area?: string | null;
                /** @description Comma list of listed, not_listed, low_credit, near_full; a store matching any of them counts. */
                store_status?: string;
                /** @description `active` counts only bookings by shoppers whose accounts are active. */
                shopper_status?: "all" | "active";
                /** @description Comma list of booking types: walk_in, pre_scheduled, on_demand. */
                types?: string;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        data: {
                            capacity: {
                                maximum: number;
                                reserved: number;
                                held: number;
                            };
                            bands: {
                                ninety: number;
                                seventy_five: number;
                                fifty: number;
                                under_fifty: number;
                                unset: number;
                            };
                            stores: {
                                id: number;
                                name: string;
                                barangay: string | null;
                                city: string | null;
                                maximum: number;
                                held: number;
                                reserved: number;
                            }[];
                            stages: {
                                pending_review: number;
                                changes_requested: number;
                                listed: number;
                                not_listed: number;
                            };
                        };
                    };
                };
            };
            401: components["responses"]["AuthenticationException"];
            422: components["responses"]["ValidationException"];
        };
    };
    "analytics.ratings": {
        parameters: {
            query: {
                from: string;
                to: string;
                /** @description The level of `area`: region, province (NCR: district), city (or town) or barangay. Sent with `area`. */
                level?: "region" | "province" | "city" | "barangay" | null;
                /** @description A PSGC code at `level`; leave both out for the whole network. */
                area?: string | null;
                /** @description Comma list of listed, not_listed, low_credit, near_full; a store matching any of them counts. */
                store_status?: string;
                /** @description `active` counts only bookings by shoppers whose accounts are active. */
                shopper_status?: "all" | "active";
                /** @description Comma list of booking types: walk_in, pre_scheduled, on_demand. */
                types?: string;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        data: {
                            range: {
                                from: string;
                                to: string;
                            };
                            total: number;
                            visible: number;
                            hidden: number;
                            average: number | null;
                            by_score: {
                                [key: string]: number;
                            };
                            low: number;
                            most_low: {
                                id: number;
                                name: string;
                                barangay: string | null;
                                city: string | null;
                                listed: boolean;
                                low: number;
                                average: number | null;
                            }[];
                        };
                    };
                };
            };
            401: components["responses"]["AuthenticationException"];
            422: components["responses"]["ValidationException"];
        };
    };
    "analytics.findings": {
        parameters: {
            query: {
                from: string;
                to: string;
                /** @description The level of `area`: region, province (NCR: district), city (or town) or barangay. Sent with `area`. */
                level?: "region" | "province" | "city" | "barangay" | null;
                /** @description A PSGC code at `level`; leave both out for the whole network. */
                area?: string | null;
                /** @description Comma list of listed, not_listed, low_credit, near_full; a store matching any of them counts. */
                store_status?: string;
                /** @description `active` counts only bookings by shoppers whose accounts are active. */
                shopper_status?: "all" | "active";
                /** @description Comma list of booking types: walk_in, pre_scheduled, on_demand. */
                types?: string;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        data: {
                            range: {
                                from: string;
                                to: string;
                            };
                            previous_range: {
                                from: string;
                                to: string;
                            };
                            findings: {
                                key: string;
                                count: number;
                                change_pct: number | null;
                                type: string | null;
                                stores: {
                                    id: number;
                                    name: string;
                                    barangay: string | null;
                                    percent: number | null;
                                    credits: number | null;
                                }[];
                                areas: {
                                    code: string;
                                    name: string;
                                    current: number;
                                    previous: number;
                                }[];
                                days: {
                                    current: {
                                        [key: string]: number;
                                    };
                                    previous: {
                                        [key: string]: number;
                                    };
                                };
                            }[];
                        };
                    };
                };
            };
            401: components["responses"]["AuthenticationException"];
            422: components["responses"]["ValidationException"];
        };
    };
    "analytics.places": {
        parameters: {
            query?: {
                /** @description Part of a region, province, city or barangay name. */
                search?: string;
                level?: "region" | "province" | "city" | "barangay" | null;
                area?: string | null;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        data: {
                            level: string;
                            code: string;
                            name: string;
                            path: string;
                            stores: number;
                        }[];
                    };
                };
            };
            401: components["responses"]["AuthenticationException"];
            422: components["responses"]["ValidationException"];
        };
    };
    "analytics.export": {
        parameters: {
            query: {
                from: string;
                to: string;
                /** @description The level of `area`: region, province (NCR: district), city (or town) or barangay. Sent with `area`. */
                level?: "region" | "province" | "city" | "barangay" | null;
                /** @description A PSGC code at `level`; leave both out for the whole network. */
                area?: string | null;
                /** @description Comma list of listed, not_listed, low_credit, near_full; a store matching any of them counts. */
                store_status?: string;
                /** @description `active` counts only bookings by shoppers whose accounts are active. */
                shopper_status?: "all" | "active";
                /** @description Comma list of booking types: walk_in, pre_scheduled, on_demand. */
                types?: string;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Excel workbook of the view. */
            200: {
                headers: {
                    /** @example attachment */
                    "Content-Disposition": string;
                    [name: string]: unknown;
                };
                content: {
                    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": string;
                };
            };
            401: components["responses"]["AuthenticationException"];
            422: components["responses"]["ValidationException"];
        };
    };
    "admin.attention": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        data: {
                            checked_at: string;
                            alerts: {
                                errors: number;
                                warnings: number;
                            };
                            applications_waiting: {
                                count: number;
                                oldest_submitted_at: string | null;
                            };
                            deferred_cod_overdue: {
                                count: number;
                                amount: string;
                            };
                            failed_checkouts: {
                                count: number;
                            };
                            low_credit_stores: {
                                count: number;
                            };
                            near_full_stores: {
                                count: number;
                            };
                            unanswered_on_demand: {
                                count: number;
                            };
                            expiring_documents: {
                                count: number;
                            };
                            system: {
                                scheduler: {
                                    last_seen_at: string | null;
                                    stale: boolean;
                                };
                                queue: {
                                    last_seen_at: string | null;
                                    stale: boolean;
                                };
                                failed_jobs_24h: number;
                                push: {
                                    sent: number;
                                    failed: number;
                                    delivery_rate: number | null;
                                };
                            };
                        };
                    };
                };
            };
            401: components["responses"]["AuthenticationException"];
        };
    };
    "auth.registerShopper": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["RegisterRequest"];
            };
        };
        responses: {
            /** @description `UserResource` */
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        data: components["schemas"]["UserResource"] & Record<string, never>;
                        token: string;
                    };
                };
            };
            422: components["responses"]["ValidationException"];
        };
    };
    "auth.registerStoreOwner": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["RegisterRequest"];
            };
        };
        responses: {
            /** @description `UserResource` */
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        data: components["schemas"]["UserResource"] & Record<string, never>;
                        token: string;
                    };
                };
            };
            422: components["responses"]["ValidationException"];
        };
    };
    "auth.login": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["LoginRequest"];
            };
        };
        responses: {
            /** @description `UserResource` */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        data: components["schemas"]["UserResource"] & Record<string, never>;
                        token: string;
                    };
                };
            };
            /** @description The password is right but the account is the other role than the sign-in page sent in `role`. No token is issued. */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        message: string;
                        errors: {
                            domain: string[];
                        };
                    };
                };
            };
            422: components["responses"]["ValidationException"];
        };
    };
    "auth.forgotPassword": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["ForgotPasswordRequest"];
            };
        };
        responses: {
            202: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        /** @constant */
                        message: "If the account exists, password reset instructions have been sent.";
                    };
                };
            };
            422: components["responses"]["ValidationException"];
        };
    };
    "auth.resetPassword": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["ResetPasswordRequest"];
            };
        };
        responses: {
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        /** @constant */
                        message: "Password reset successfully.";
                    };
                };
            };
            422: components["responses"]["ValidationException"];
        };
    };
    "auth.logout": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        /** @constant */
                        message: "Logged out.";
                    };
                };
            };
            401: components["responses"]["AuthenticationException"];
        };
    };
    "auth.logoutAll": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        /** @constant */
                        message: "All sessions were logged out.";
                    };
                };
            };
            401: components["responses"]["AuthenticationException"];
        };
    };
    "auth.verifyContact": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["VerifyContactRequest"];
            };
        };
        responses: {
            /** @description `UserResource` */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        data: components["schemas"]["UserResource"];
                    };
                };
            };
            401: components["responses"]["AuthenticationException"];
            403: components["responses"]["AuthorizationException"];
            422: components["responses"]["ValidationException"];
        };
    };
    "auth.resendVerification": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        /** @constant */
                        message: "A new verification code was sent.";
                    };
                };
            };
            401: components["responses"]["AuthenticationException"];
        };
    };
    "booking.index": {
        parameters: {
            query?: {
                status?: components["schemas"]["BookingStatus"] | null;
                booking_type?: components["schemas"]["BookingType"] | null;
                exclude_booking_type?: components["schemas"]["BookingType"] | null;
                from?: string | null;
                to?: string | null;
                per_page?: number | null;
                scope?: "current" | "history" | null;
                sort?: "newest" | "oldest" | "deadline" | null;
                page?: number | null;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Paginated set of `BookingResource` */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        data: components["schemas"]["BookingResource"][];
                        links: {
                            first: string | null;
                            last: string | null;
                            prev: string | null;
                            next: string | null;
                        };
                        meta: {
                            current_page: number;
                            from: number | null;
                            last_page: number;
                            /** @description Generated paginator links. */
                            links: {
                                url: string | null;
                                label: string;
                                active: boolean;
                            }[];
                            /** @description Base path for paginator generated URLs. */
                            path: string | null;
                            /** @description Number of items shown per page. */
                            per_page: number;
                            /** @description Number of the last item in the slice. */
                            to: number | null;
                            /** @description Total number of items being paginated. */
                            total: number;
                        };
                    };
                };
            };
            401: components["responses"]["AuthenticationException"];
            403: components["responses"]["AuthorizationException"];
            422: components["responses"]["ValidationException"];
        };
    };
    "booking.store": {
        parameters: {
            query?: never;
            header: {
                /** @description Unique key for safely replaying this mutation. */
                "Idempotency-Key": string;
            };
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["CreateBookingRequest"];
            };
        };
        responses: {
            /** @description `BookingResource` */
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        data: components["schemas"]["BookingResource"];
                    };
                };
            };
            401: components["responses"]["AuthenticationException"];
            403: components["responses"]["AuthorizationException"];
            422: components["responses"]["ValidationException"];
        };
    };
    "booking.show": {
        parameters: {
            query?: {
                status?: components["schemas"]["BookingStatus"] | null;
                booking_type?: components["schemas"]["BookingType"] | null;
                exclude_booking_type?: components["schemas"]["BookingType"] | null;
                from?: string | null;
                to?: string | null;
                per_page?: number | null;
                scope?: "current" | "history" | null;
                sort?: "newest" | "oldest" | "deadline" | null;
                page?: number | null;
            };
            header?: never;
            path: {
                booking: number;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description `BookingResource` */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        data: components["schemas"]["BookingResource"];
                    };
                };
            };
            401: components["responses"]["AuthenticationException"];
            403: components["responses"]["AuthorizationException"];
            422: components["responses"]["ValidationException"];
        };
    };
    bookingCancellation: {
        parameters: {
            query?: never;
            header: {
                /** @description Unique key for safely replaying this mutation. */
                "Idempotency-Key": string;
            };
            path: {
                booking: number;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["ReasonRequest"];
            };
        };
        responses: {
            /** @description `BookingResource` */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        data: components["schemas"]["BookingResource"];
                    };
                };
            };
            401: components["responses"]["AuthenticationException"];
            403: components["responses"]["AuthorizationException"];
            422: components["responses"]["ValidationException"];
        };
    };
    bookingOptions: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description `BookingOptionsResource` */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        data: components["schemas"]["BookingOptionsResource"];
                    };
                };
            };
            401: components["responses"]["AuthenticationException"];
            /** @description An error */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        /**
                         * @description Error overview.
                         * @example
                         */
                        message: string;
                    };
                };
            };
        };
    };
    bookingParcel: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                booking: number;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Array of `ParcelResource` */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        data: components["schemas"]["ParcelResource"][];
                    };
                };
            };
            401: components["responses"]["AuthenticationException"];
            403: components["responses"]["AuthorizationException"];
        };
    };
    bookingPaymentObligation: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                booking: number;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Array of `PaymentObligationResource` */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        data: components["schemas"]["PaymentObligationResource"][];
                    };
                };
            };
            401: components["responses"]["AuthenticationException"];
            403: components["responses"]["AuthorizationException"];
        };
    };
    bookingQr: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                booking: number;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        data: {
                            booking_qr: string | null;
                            expires_at: string;
                        };
                    };
                };
            };
            401: components["responses"]["AuthenticationException"];
            403: components["responses"]["AuthorizationException"];
            404: components["responses"]["ModelNotFoundException"];
        };
    };
    bookingQuote: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                store: number;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["BookingQuoteRequest"];
            };
        };
        responses: {
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        data: {
                            combined_service_fee: string;
                            line_items: {
                                parcel_index: number;
                                size_category: string;
                                allocated_fee: string;
                            }[];
                            service_fee_payment_method: components["schemas"]["PaymentMethod"];
                            payment_breakdown: {
                                service_fee: {
                                    combined_service_fee: string;
                                    line_items: {
                                        parcel_index: number;
                                        size_category: string;
                                        allocated_fee: string;
                                    }[];
                                };
                                cod: {
                                    parcels: {
                                        parcel_index: number;
                                        cod_amount: string;
                                        cod_funding_mode: string;
                                        digital_payment_provider: string | null;
                                        digital_cod_amount: string;
                                        cash_cod_amount: string;
                                        cod_conversion_rate: string;
                                        cod_conversion_fee: string;
                                        digital_expected_total: string;
                                        cash_expected_total: string;
                                        total_expected_amount?: string;
                                    }[];
                                    totals: {
                                        cod_amount: string;
                                        digital_cod_amount: string;
                                        cash_cod_amount: string;
                                        cod_conversion_fee: string;
                                        digital_expected_total: string;
                                        cash_expected_total: string;
                                        total_expected_amount: string;
                                    };
                                };
                                totals: {
                                    service_fee: string;
                                    cod_amount: string;
                                    cod_conversion_fee: string;
                                    digital_due: string;
                                    cash_due: string;
                                    grand_total: string;
                                };
                            };
                            capacity: {
                                required: number;
                                available: number;
                                is_available: boolean;
                            };
                            credits: {
                                required: number;
                                available: number;
                                is_available: boolean;
                            };
                            is_available: string;
                            unavailable_reasons: string[];
                            deferred_reimbursement_estimates: {
                                parcel_index: number;
                                principal_amount: string;
                                cash: {
                                    /** @constant */
                                    currency: "PHP";
                                    principal_amount: string;
                                    conversion_enabled: boolean;
                                    conversion_rate: string;
                                    conversion_fee: string;
                                    premium_rate: string;
                                    premium_fee: string;
                                    total_due: string;
                                };
                                digital: {
                                    /** @constant */
                                    currency: "PHP";
                                    principal_amount: string;
                                    conversion_enabled: boolean;
                                    conversion_rate: string;
                                    conversion_fee: string;
                                    premium_rate: string;
                                    premium_fee: string;
                                    total_due: string;
                                } | null;
                            }[];
                        };
                    };
                };
            };
            401: components["responses"]["AuthenticationException"];
            403: components["responses"]["AuthorizationException"];
            422: components["responses"]["ValidationException"];
        };
    };
    bookingTimeline: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                booking: number;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Paginated set of `BookingEventResource` */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        data: components["schemas"]["BookingEventResource"][];
                        links: {
                            first: string | null;
                            last: string | null;
                            prev: string | null;
                            next: string | null;
                        };
                        meta: {
                            current_page: number;
                            from: number | null;
                            last_page: number;
                            /** @description Generated paginator links. */
                            links: {
                                url: string | null;
                                label: string;
                                active: boolean;
                            }[];
                            /** @description Base path for paginator generated URLs. */
                            path: string | null;
                            /** @description Number of items shown per page. */
                            per_page: number;
                            /** @description Number of the last item in the slice. */
                            to: number | null;
                            /** @description Total number of items being paginated. */
                            total: number;
                        };
                    };
                };
            };
            401: components["responses"]["AuthenticationException"];
            403: components["responses"]["AuthorizationException"];
        };
    };
    cashConfirmation: {
        parameters: {
            query?: never;
            header: {
                /** @description Unique key for safely replaying this cash confirmation. */
                "Idempotency-Key": string;
            };
            path: {
                booking: number;
            };
            cookie?: never;
        };
        requestBody?: {
            content: {
                "application/json": components["schemas"]["ConfirmCashBookingPaymentRequest"];
            };
        };
        responses: {
            /** @description `BookingResource` */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        data: components["schemas"]["BookingResource"];
                    };
                };
            };
            401: components["responses"]["AuthenticationException"];
            403: components["responses"]["AuthorizationException"];
            /** @description The payment window closed or the booking no longer takes a cash confirmation. */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        message: string;
                        errors: {
                            domain: string[];
                        };
                    };
                };
            };
            422: components["responses"]["ValidationException"];
        };
    };
    "claimCredential.show": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                booking: number;
                parcel: number;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description `ClaimCredentialResource` */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        data: components["schemas"]["ClaimCredentialResource"];
                    };
                };
            };
            401: components["responses"]["AuthenticationException"];
            403: components["responses"]["AuthorizationException"];
        };
    };
    "claimCredential.regenerate": {
        parameters: {
            query?: never;
            header: {
                /** @description Unique key for safely replaying this mutation. */
                "Idempotency-Key": string;
            };
            path: {
                booking: number;
                parcel: number;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description `ClaimCredentialResource` */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        data: components["schemas"]["ClaimCredentialResource"];
                    };
                };
            };
            401: components["responses"]["AuthenticationException"];
            403: components["responses"]["AuthorizationException"];
            422: components["responses"]["ValidationException"];
        };
    };
    claimFee: {
        parameters: {
            query?: never;
            header: {
                /** @description Unique key for safely replaying this cash confirmation. */
                "Idempotency-Key": string;
            };
            path: {
                booking: number;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description `BookingResource` */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        data: components["schemas"]["BookingResource"];
                    };
                };
            };
            401: components["responses"]["AuthenticationException"];
            403: components["responses"]["AuthorizationException"];
            /** @description The booking has no claim-stage service fee waiting to be collected. */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        message: string;
                        errors: {
                            domain: string[];
                        };
                    };
                };
            };
            422: components["responses"]["ValidationException"];
        };
    };
    "courierSettlement.shopperShow": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                booking: number;
                parcel: number;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description `CourierSettlementResource` */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        data: components["schemas"]["CourierSettlementResource"];
                    };
                };
            };
            401: components["responses"]["AuthenticationException"];
            403: components["responses"]["AuthorizationException"];
        };
    };
    "courierSettlement.ownerShow": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                booking: number;
                parcel: number;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description `CourierSettlementResource` */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        data: components["schemas"]["CourierSettlementResource"];
                    };
                };
            };
            401: components["responses"]["AuthenticationException"];
            403: components["responses"]["AuthorizationException"];
        };
    };
    "courierSettlement.payment": {
        parameters: {
            query?: never;
            header: {
                /** @description Unique key for safely replaying this mutation. */
                "Idempotency-Key": string;
            };
            path: {
                booking: number;
                parcel: number;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "multipart/form-data": components["schemas"]["CourierSettlementPaymentRequest"];
            };
        };
        responses: {
            /** @description `CourierSettlementResource` */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        data: components["schemas"]["CourierSettlementResource"];
                    };
                };
            };
            401: components["responses"]["AuthenticationException"];
            403: components["responses"]["AuthorizationException"];
            /** @description The courier payment cannot be recorded. */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        message: string;
                        errors: {
                            domain: string[];
                        };
                    };
                };
            };
            422: components["responses"]["ValidationException"];
            /** @description Private-file upload rate limit exceeded. */
            429: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": string;
                };
            };
            /** @description Private-file service temporarily unavailable. */
            503: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": string;
                };
            };
        };
    };
    "courierSettlement.refusal": {
        parameters: {
            query?: never;
            header: {
                /** @description Unique key for safely replaying this mutation. */
                "Idempotency-Key": string;
            };
            path: {
                booking: number;
                parcel: number;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "multipart/form-data": components["schemas"]["CourierSettlementReasonRequest"];
            };
        };
        responses: {
            /** @description `CourierSettlementResource` */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        data: components["schemas"]["CourierSettlementResource"];
                    };
                };
            };
            401: components["responses"]["AuthenticationException"];
            403: components["responses"]["AuthorizationException"];
            422: components["responses"]["ValidationException"];
            /** @description Private-file upload rate limit exceeded. */
            429: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": string;
                };
            };
            /** @description Private-file service temporarily unavailable. */
            503: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": string;
                };
            };
        };
    };
    "courierSettlement.reversal": {
        parameters: {
            query?: never;
            header: {
                /** @description Unique key for safely replaying this mutation. */
                "Idempotency-Key": string;
            };
            path: {
                booking: number;
                parcel: number;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "multipart/form-data": components["schemas"]["CourierSettlementReasonRequest"];
            };
        };
        responses: {
            /** @description `CourierSettlementResource` */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        data: components["schemas"]["CourierSettlementResource"];
                    };
                };
            };
            401: components["responses"]["AuthenticationException"];
            403: components["responses"]["AuthorizationException"];
            422: components["responses"]["ValidationException"];
            /** @description Private-file upload rate limit exceeded. */
            429: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": string;
                };
            };
            /** @description Private-file service temporarily unavailable. */
            503: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": string;
                };
            };
        };
    };
    "courierSettlement.recovery": {
        parameters: {
            query?: never;
            header: {
                /** @description Unique key for safely replaying this mutation. */
                "Idempotency-Key": string;
            };
            path: {
                booking: number;
                parcel: number;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "multipart/form-data": components["schemas"]["CourierSettlementReasonRequest"];
            };
        };
        responses: {
            /** @description `CourierSettlementResource` */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        data: components["schemas"]["CourierSettlementResource"];
                    };
                };
            };
            401: components["responses"]["AuthenticationException"];
            403: components["responses"]["AuthorizationException"];
            422: components["responses"]["ValidationException"];
            /** @description Private-file upload rate limit exceeded. */
            429: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": string;
                };
            };
            /** @description Private-file service temporarily unavailable. */
            503: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": string;
                };
            };
        };
    };
    "courierSettlement.evidence_0.get.admin.courier.settlements.settlement.events.event.evidence": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                settlement: number;
                event: number;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Authorized private courier-settlement evidence stream. */
            200: {
                headers: {
                    "Transfer-Encoding": "chunked";
                    [name: string]: unknown;
                };
                content: {
                    "text/html": string;
                    "application/octet-stream": string;
                };
            };
            401: components["responses"]["AuthenticationException"];
            403: components["responses"]["AuthorizationException"];
            404: components["responses"]["ModelNotFoundException"];
            /** @description Private-file service temporarily unavailable. */
            503: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": string;
                };
            };
        };
    };
    "courierSettlement.evidence_0.get.courier.settlements.settlement.events.event.evidence": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                settlement: number;
                event: number;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Authorized private courier-settlement evidence stream. */
            200: {
                headers: {
                    "Transfer-Encoding": "chunked";
                    [name: string]: unknown;
                };
                content: {
                    "text/html": string;
                    "application/octet-stream": string;
                };
            };
            401: components["responses"]["AuthenticationException"];
            403: components["responses"]["AuthorizationException"];
            404: components["responses"]["ModelNotFoundException"];
            /** @description Private-file service temporarily unavailable. */
            503: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": string;
                };
            };
        };
    };
    "credit.plans": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Paginated set of `CreditPlanResource` */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        data: components["schemas"]["CreditPlanResource"][];
                        links: {
                            first: string | null;
                            last: string | null;
                            prev: string | null;
                            next: string | null;
                        };
                        meta: {
                            current_page: number;
                            from: number | null;
                            last_page: number;
                            /** @description Generated paginator links. */
                            links: {
                                url: string | null;
                                label: string;
                                active: boolean;
                            }[];
                            /** @description Base path for paginator generated URLs. */
                            path: string | null;
                            /** @description Number of items shown per page. */
                            per_page: number;
                            /** @description Number of the last item in the slice. */
                            to: number | null;
                            /** @description Total number of items being paginated. */
                            total: number;
                        };
                    };
                };
            };
            401: components["responses"]["AuthenticationException"];
            403: components["responses"]["AuthorizationException"];
        };
    };
    "credit.accessStatus": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        data: {
                            credit_balance: number;
                            reserved_credits: number;
                            available_credits: number;
                            credits_low: boolean;
                            is_eligible: boolean;
                            unavailable_reasons: string[];
                            credit_checkout_available: boolean;
                            credit_checkout_test_mode: boolean;
                        };
                    };
                };
            };
            401: components["responses"]["AuthenticationException"];
            403: components["responses"]["AuthorizationException"];
        };
    };
    "credit.purchases": {
        parameters: {
            query?: {
                per_page?: number;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Paginated set of `CreditPurchaseResource` */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        data: components["schemas"]["CreditPurchaseResource"][];
                        links: {
                            first: string | null;
                            last: string | null;
                            prev: string | null;
                            next: string | null;
                        };
                        meta: {
                            current_page: number;
                            from: number | null;
                            last_page: number;
                            /** @description Generated paginator links. */
                            links: {
                                url: string | null;
                                label: string;
                                active: boolean;
                            }[];
                            /** @description Base path for paginator generated URLs. */
                            path: string | null;
                            /** @description Number of items shown per page. */
                            per_page: number;
                            /** @description Number of the last item in the slice. */
                            to: number | null;
                            /** @description Total number of items being paginated. */
                            total: number;
                        };
                    };
                };
            };
            401: components["responses"]["AuthenticationException"];
            403: components["responses"]["AuthorizationException"];
            422: components["responses"]["ValidationException"];
        };
    };
    "credit.purchase": {
        parameters: {
            query?: never;
            header: {
                /** @description Unique key for safely replaying this request. */
                "Idempotency-Key": string;
            };
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["StoreCreditPurchaseRequest"];
            };
        };
        responses: {
            /** @description `CreditPurchaseResource` */
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        data: components["schemas"]["CreditPurchaseResource"];
                    };
                };
            };
            401: components["responses"]["AuthenticationException"];
            403: components["responses"]["AuthorizationException"];
            /** @description Another top-up is still waiting for payment; the message names it. */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": string;
                };
            };
            422: components["responses"]["ValidationException"];
            /** @description Credit purchase rate limit exceeded. */
            429: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": string;
                };
            };
            /** @description Credit checkout temporarily unavailable. */
            503: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": string;
                };
            };
        };
    };
    "credit.show": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                purchase: number;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description `CreditPurchaseResource` */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        data: components["schemas"]["CreditPurchaseResource"];
                    };
                };
            };
            401: components["responses"]["AuthenticationException"];
            403: components["responses"]["AuthorizationException"];
        };
    };
    "credit.cancel": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                purchase: number;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description `CreditPurchaseResource` */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        data: components["schemas"]["CreditPurchaseResource"];
                    };
                };
            };
            401: components["responses"]["AuthenticationException"];
            403: components["responses"]["AuthorizationException"];
            /** @description A payment for this top-up is in progress, or its checkout is still starting. */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": string;
                };
            };
            /** @description Credit checkout temporarily unavailable. */
            503: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": string;
                };
            };
        };
    };
    "credit.ledger": {
        parameters: {
            query?: {
                per_page?: number;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Paginated set of `CreditLedgerEntryResource` */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        data: components["schemas"]["CreditLedgerEntryResource"][];
                        links: {
                            first: string | null;
                            last: string | null;
                            prev: string | null;
                            next: string | null;
                        };
                        meta: {
                            current_page: number;
                            from: number | null;
                            last_page: number;
                            /** @description Generated paginator links. */
                            links: {
                                url: string | null;
                                label: string;
                                active: boolean;
                            }[];
                            /** @description Base path for paginator generated URLs. */
                            path: string | null;
                            /** @description Number of items shown per page. */
                            per_page: number;
                            /** @description Number of the last item in the slice. */
                            to: number | null;
                            /** @description Total number of items being paginated. */
                            total: number;
                        };
                    };
                };
            };
            401: components["responses"]["AuthenticationException"];
            403: components["responses"]["AuthorizationException"];
            422: components["responses"]["ValidationException"];
        };
    };
    "creditPlanManagement.index": {
        parameters: {
            query?: {
                per_page?: number;
                page?: number;
                status?: string;
                /** @description Audit lists: whose events (system means no actor). */
                role?: "administrator" | "store_owner" | "shopper" | "system";
                /** @description Audit lists: comma-separated action prefixes, any of which may match. */
                type?: string;
                /** @description Audit lists: refused means anything but success (failure, failed, refused). */
                outcome?: "success" | "refused";
                store_id?: number;
                user_id?: number;
                search?: string;
                from?: string;
                to?: string;
                sort?: "newest" | "oldest" | "name" | "-name" | "status" | "-status";
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Paginated set of `CreditPlanResource` */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        data: components["schemas"]["CreditPlanResource"][];
                        links: {
                            first: string | null;
                            last: string | null;
                            prev: string | null;
                            next: string | null;
                        };
                        meta: {
                            current_page: number;
                            from: number | null;
                            last_page: number;
                            /** @description Generated paginator links. */
                            links: {
                                url: string | null;
                                label: string;
                                active: boolean;
                            }[];
                            /** @description Base path for paginator generated URLs. */
                            path: string | null;
                            /** @description Number of items shown per page. */
                            per_page: number;
                            /** @description Number of the last item in the slice. */
                            to: number | null;
                            /** @description Total number of items being paginated. */
                            total: number;
                        };
                    };
                };
            };
            401: components["responses"]["AuthenticationException"];
            422: components["responses"]["ValidationException"];
        };
    };
    "creditPlanManagement.store": {
        parameters: {
            query?: never;
            header: {
                /** @description Unique key for safely replaying credit plan creation. */
                "Idempotency-Key": string;
            };
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["CreateCreditPlanRequest"];
            };
        };
        responses: {
            /** @description `CreditPlanResource` */
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        data: components["schemas"]["CreditPlanResource"];
                    };
                };
            };
            401: components["responses"]["AuthenticationException"];
            422: components["responses"]["ValidationException"];
        };
    };
    "creditPlanManagement.update": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                /** @description The plan ID */
                plan: number;
            };
            cookie?: never;
        };
        requestBody?: {
            content: {
                "application/json": components["schemas"]["UpdateCreditPlanRequest"];
            };
        };
        responses: {
            /** @description `CreditPlanResource` */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        data: components["schemas"]["CreditPlanResource"];
                    };
                };
            };
            401: components["responses"]["AuthenticationException"];
            404: components["responses"]["ModelNotFoundException"];
            422: components["responses"]["ValidationException"];
        };
    };
    "creditPlanManagement.activate": {
        parameters: {
            query?: never;
            header: {
                /** @description Unique key for safely replaying this state change. */
                "Idempotency-Key": string;
            };
            path: {
                /** @description The plan ID */
                plan: number;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["AdminMutationRequest"];
            };
        };
        responses: {
            /** @description `CreditPlanResource` */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        data: components["schemas"]["CreditPlanResource"];
                    };
                };
            };
            401: components["responses"]["AuthenticationException"];
            404: components["responses"]["ModelNotFoundException"];
            422: components["responses"]["ValidationException"];
        };
    };
    "creditPlanManagement.deactivate": {
        parameters: {
            query?: never;
            header: {
                /** @description Unique key for safely replaying this state change. */
                "Idempotency-Key": string;
            };
            path: {
                /** @description The plan ID */
                plan: number;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["AdminMutationRequest"];
            };
        };
        responses: {
            /** @description `CreditPlanResource` */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        data: components["schemas"]["CreditPlanResource"];
                    };
                };
            };
            401: components["responses"]["AuthenticationException"];
            404: components["responses"]["ModelNotFoundException"];
            422: components["responses"]["ValidationException"];
        };
    };
    "creditPurchaseReview.index": {
        parameters: {
            query?: {
                per_page?: number;
                page?: number;
                store_id?: number;
                /** @description A record or booking number, or part of a store's name (ratings: also the comment). */
                search?: string;
                /** @description First Philippine calendar day, inclusive. */
                from?: string;
                /** @description Last Philippine calendar day, inclusive; at most 366 days after `from`. */
                to?: string;
                sort?: "newest" | "oldest" | "amount" | "-amount";
                /** @description The level of `area`: region, province (NCR: district), city (or town) or barangay. Sent with `area`. */
                level?: "region" | "province" | "city" | "barangay" | null;
                /** @description A PSGC code at `level`; leave both out for the whole network. */
                area?: string | null;
                /** @description Comma list of listed, not_listed, low_credit, near_full; a store matching any of them counts. */
                store_status?: string;
                /** @description `active` counts only bookings by shoppers whose accounts are active. */
                shopper_status?: "all" | "active";
                /** @description Comma list of booking types: walk_in, pre_scheduled, on_demand. */
                types?: string;
                /** @description Comma list of credit purchase statuses. */
                status?: string;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Paginated set of `CreditPurchaseResource` */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        data: (components["schemas"]["CreditPurchaseResource"] & Record<string, never>)[];
                        links: {
                            first: string | null;
                            last: string | null;
                            prev: string | null;
                            next: string | null;
                        };
                        meta: {
                            current_page: number;
                            from: number | null;
                            last_page: number;
                            /** @description Generated paginator links. */
                            links: {
                                url: string | null;
                                label: string;
                                active: boolean;
                            }[];
                            /** @description Base path for paginator generated URLs. */
                            path: string | null;
                            /** @description Number of items shown per page. */
                            per_page: number;
                            /** @description Number of the last item in the slice. */
                            to: number | null;
                            /** @description Total number of items being paginated. */
                            total: number;
                        };
                    };
                };
            };
            401: components["responses"]["AuthenticationException"];
            422: components["responses"]["ValidationException"];
        };
    };
    "creditPurchaseReview.export": {
        parameters: {
            query?: {
                per_page?: number;
                page?: number;
                store_id?: number;
                /** @description A record or booking number, or part of a store's name (ratings: also the comment). */
                search?: string;
                /** @description First Philippine calendar day, inclusive. */
                from?: string;
                /** @description Last Philippine calendar day, inclusive; at most 366 days after `from`. */
                to?: string;
                sort?: "newest" | "oldest" | "amount" | "-amount";
                /** @description The level of `area`: region, province (NCR: district), city (or town) or barangay. Sent with `area`. */
                level?: "region" | "province" | "city" | "barangay" | null;
                /** @description A PSGC code at `level`; leave both out for the whole network. */
                area?: string | null;
                /** @description Comma list of listed, not_listed, low_credit, near_full; a store matching any of them counts. */
                store_status?: string;
                /** @description `active` counts only bookings by shoppers whose accounts are active. */
                shopper_status?: "all" | "active";
                /** @description Comma list of booking types: walk_in, pre_scheduled, on_demand. */
                types?: string;
                /** @description Comma list of credit purchase statuses. */
                status?: string;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Excel sheet of the filtered credit checkouts. */
            200: {
                headers: {
                    /** @example attachment */
                    "Content-Disposition": string;
                    [name: string]: unknown;
                };
                content: {
                    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": string;
                };
            };
            401: components["responses"]["AuthenticationException"];
            422: components["responses"]["ValidationException"];
        };
    };
    "creditPurchaseReview.confirm": {
        parameters: {
            query?: never;
            header: {
                /** @description Unique key for safely replaying this decision. */
                "Idempotency-Key": string;
            };
            path: {
                /** @description The purchase ID */
                purchase: number;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["AdminMutationRequest"];
            };
        };
        responses: {
            /** @description `CreditPurchaseResource` */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        data: components["schemas"]["CreditPurchaseResource"] & Record<string, never>;
                    };
                };
            };
            401: components["responses"]["AuthenticationException"];
            404: components["responses"]["ModelNotFoundException"];
            422: components["responses"]["ValidationException"];
        };
    };
    "creditPurchaseReview.reject": {
        parameters: {
            query?: never;
            header: {
                /** @description Unique key for safely replaying this decision. */
                "Idempotency-Key": string;
            };
            path: {
                /** @description The purchase ID */
                purchase: number;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["AdminReasonRequest"];
            };
        };
        responses: {
            /** @description `CreditPurchaseResource` */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        data: components["schemas"]["CreditPurchaseResource"] & Record<string, never>;
                    };
                };
            };
            401: components["responses"]["AuthenticationException"];
            404: components["responses"]["ModelNotFoundException"];
            422: components["responses"]["ValidationException"];
        };
    };
    "deferredCod.show": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                booking: number;
                parcel: number;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description `DeferredCodResource` */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        data: components["schemas"]["DeferredCodResource"];
                    };
                };
            };
            401: components["responses"]["AuthenticationException"];
            403: components["responses"]["AuthorizationException"];
        };
    };
    "deferredCod.request": {
        parameters: {
            query?: never;
            header: {
                /** @description Unique key for safely replaying this mutation. */
                "Idempotency-Key": string;
            };
            path: {
                booking: number;
                parcel: number;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description `DeferredCodResource` */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        data: components["schemas"]["DeferredCodResource"];
                    };
                };
            };
            401: components["responses"]["AuthenticationException"];
            403: components["responses"]["AuthorizationException"];
            422: components["responses"]["ValidationException"];
        };
    };
    "deferredCod.reimbursementReference": {
        parameters: {
            query?: never;
            header: {
                /** @description Unique key for safely replaying this mutation. */
                "Idempotency-Key": string;
            };
            path: {
                booking: number;
                parcel: number;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "multipart/form-data": components["schemas"]["ReimbursementReferenceRequest"];
            };
        };
        responses: {
            /** @description `PaymentReferenceResource` */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        data: components["schemas"]["PaymentReferenceResource"];
                    };
                };
            };
            401: components["responses"]["AuthenticationException"];
            403: components["responses"]["AuthorizationException"];
            422: components["responses"]["ValidationException"];
            /** @description Private-file upload rate limit exceeded. */
            429: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": string;
                };
            };
            /** @description Private-file service temporarily unavailable. */
            503: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": string;
                };
            };
        };
    };
    "deferredCod.markPaid": {
        parameters: {
            query?: never;
            header: {
                /** @description Unique key for safely replaying this mutation. */
                "Idempotency-Key": string;
            };
            path: {
                booking: number;
                parcel: number;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description `DeferredCodResource` */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        data: components["schemas"]["DeferredCodResource"];
                    };
                };
            };
            401: components["responses"]["AuthenticationException"];
            403: components["responses"]["AuthorizationException"];
            422: components["responses"]["ValidationException"];
        };
    };
    "deferredCod.confirmReimbursement": {
        parameters: {
            query?: never;
            header: {
                /** @description Unique key for safely replaying this mutation. */
                "Idempotency-Key": string;
            };
            path: {
                booking: number;
                parcel: number;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["ConfirmReimbursementRequest"];
            };
        };
        responses: {
            /** @description `DeferredCodResource` */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        data: components["schemas"]["DeferredCodResource"];
                    };
                };
            };
            401: components["responses"]["AuthenticationException"];
            403: components["responses"]["AuthorizationException"];
            422: components["responses"]["ValidationException"];
        };
    };
    "deferredCod.ownerIndex": {
        parameters: {
            query?: {
                status?: components["schemas"]["DeferredCodStatus"];
                overdue?: boolean;
                per_page?: number;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Paginated set of `DeferredCodResource` */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        data: components["schemas"]["DeferredCodResource"][];
                        links: {
                            first: string | null;
                            last: string | null;
                            prev: string | null;
                            next: string | null;
                        };
                        meta: {
                            current_page: number;
                            from: number | null;
                            last_page: number;
                            /** @description Generated paginator links. */
                            links: {
                                url: string | null;
                                label: string;
                                active: boolean;
                            }[];
                            /** @description Base path for paginator generated URLs. */
                            path: string | null;
                            /** @description Number of items shown per page. */
                            per_page: number;
                            /** @description Number of the last item in the slice. */
                            to: number | null;
                            /** @description Total number of items being paginated. */
                            total: number;
                        };
                    };
                };
            };
            401: components["responses"]["AuthenticationException"];
            403: components["responses"]["AuthorizationException"];
            422: components["responses"]["ValidationException"];
        };
    };
    "deferredCod.ownerShow": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                booking: number;
                parcel: number;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description `DeferredCodResource` */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        data: components["schemas"]["DeferredCodResource"];
                    };
                };
            };
            401: components["responses"]["AuthenticationException"];
            403: components["responses"]["AuthorizationException"];
        };
    };
    "deferredCod.markDefaulted": {
        parameters: {
            query?: never;
            header: {
                /** @description Unique key for safely replaying this mutation. */
                "Idempotency-Key": string;
            };
            path: {
                booking: number;
                parcel: number;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["DefaultDeferredCodRequest"];
            };
        };
        responses: {
            /** @description `DeferredCodResource` */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        data: components["schemas"]["DeferredCodResource"];
                    };
                };
            };
            401: components["responses"]["AuthenticationException"];
            403: components["responses"]["AuthorizationException"];
            422: components["responses"]["ValidationException"];
        };
    };
    "notification.index": {
        parameters: {
            query?: {
                unread?: boolean;
                per_page?: number;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Paginated set of `NotificationResource` */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        data: components["schemas"]["NotificationResource"][];
                        links: {
                            first: string | null;
                            last: string | null;
                            prev: string | null;
                            next: string | null;
                        };
                        meta: {
                            current_page: number;
                            from: number | null;
                            last_page: number;
                            /** @description Generated paginator links. */
                            links: {
                                url: string | null;
                                label: string;
                                active: boolean;
                            }[];
                            /** @description Base path for paginator generated URLs. */
                            path: string | null;
                            /** @description Number of items shown per page. */
                            per_page: number;
                            /** @description Number of the last item in the slice. */
                            to: number | null;
                            /** @description Total number of items being paginated. */
                            total: number;
                        };
                    };
                };
            };
            401: components["responses"]["AuthenticationException"];
        };
    };
    "notification.unreadCount": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        data: {
                            count: number;
                        };
                    };
                };
            };
            401: components["responses"]["AuthenticationException"];
        };
    };
    "notification.read": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                notification: number;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description `NotificationResource` */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        data: components["schemas"]["NotificationResource"];
                    };
                };
            };
            401: components["responses"]["AuthenticationException"];
            403: components["responses"]["AuthorizationException"];
        };
    };
    "notification.readAll": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        data: {
                            updated: number;
                        };
                    };
                };
            };
            401: components["responses"]["AuthenticationException"];
        };
    };
    "oversight.auditLogs": {
        parameters: {
            query?: {
                per_page?: number;
                page?: number;
                status?: string;
                /** @description Audit lists: whose events (system means no actor). */
                role?: "administrator" | "store_owner" | "shopper" | "system";
                /** @description Audit lists: comma-separated action prefixes, any of which may match. */
                type?: string;
                /** @description Audit lists: refused means anything but success (failure, failed, refused). */
                outcome?: "success" | "refused";
                store_id?: number;
                user_id?: number;
                search?: string;
                from?: string;
                to?: string;
                sort?: "newest" | "oldest" | "name" | "-name" | "status" | "-status";
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Paginated set of `AdminAuditLogResource` */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        data: (components["schemas"]["AdminAuditLogResource"] & Record<string, never>)[];
                        links: {
                            first: string | null;
                            last: string | null;
                            prev: string | null;
                            next: string | null;
                        };
                        meta: {
                            current_page: number;
                            from: number | null;
                            last_page: number;
                            /** @description Generated paginator links. */
                            links: {
                                url: string | null;
                                label: string;
                                active: boolean;
                            }[];
                            /** @description Base path for paginator generated URLs. */
                            path: string | null;
                            /** @description Number of items shown per page. */
                            per_page: number;
                            /** @description Number of the last item in the slice. */
                            to: number | null;
                            /** @description Total number of items being paginated. */
                            total: number;
                        };
                    };
                };
            };
            401: components["responses"]["AuthenticationException"];
            422: components["responses"]["ValidationException"];
        };
    };
    "oversight.systemActivity": {
        parameters: {
            query?: {
                per_page?: number;
                page?: number;
                status?: string;
                /** @description Audit lists: whose events (system means no actor). */
                role?: "administrator" | "store_owner" | "shopper" | "system";
                /** @description Audit lists: comma-separated action prefixes, any of which may match. */
                type?: string;
                /** @description Audit lists: refused means anything but success (failure, failed, refused). */
                outcome?: "success" | "refused";
                store_id?: number;
                user_id?: number;
                search?: string;
                from?: string;
                to?: string;
                sort?: "newest" | "oldest" | "name" | "-name" | "status" | "-status";
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Paginated set of `AdminAuditLogResource` */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        data: (components["schemas"]["AdminAuditLogResource"] & Record<string, never>)[];
                        links: {
                            first: string | null;
                            last: string | null;
                            prev: string | null;
                            next: string | null;
                        };
                        meta: {
                            current_page: number;
                            from: number | null;
                            last_page: number;
                            /** @description Generated paginator links. */
                            links: {
                                url: string | null;
                                label: string;
                                active: boolean;
                            }[];
                            /** @description Base path for paginator generated URLs. */
                            path: string | null;
                            /** @description Number of items shown per page. */
                            per_page: number;
                            /** @description Number of the last item in the slice. */
                            to: number | null;
                            /** @description Total number of items being paginated. */
                            total: number;
                        };
                    };
                };
            };
            401: components["responses"]["AuthenticationException"];
            422: components["responses"]["ValidationException"];
        };
    };
    "oversight.bookings": {
        parameters: {
            query?: {
                per_page?: number;
                page?: number;
                store_id?: number;
                /** @description A record or booking number, or part of a store's name (ratings: also the comment). */
                search?: string;
                /** @description First Philippine calendar day, inclusive. */
                from?: string;
                /** @description Last Philippine calendar day, inclusive; at most 366 days after `from`. */
                to?: string;
                sort?: "newest" | "oldest";
                /** @description The level of `area`: region, province (NCR: district), city (or town) or barangay. Sent with `area`. */
                level?: "region" | "province" | "city" | "barangay" | null;
                /** @description A PSGC code at `level`; leave both out for the whole network. */
                area?: string | null;
                /** @description Comma list of listed, not_listed, low_credit, near_full; a store matching any of them counts. */
                store_status?: string;
                /** @description `active` counts only bookings by shoppers whose accounts are active. */
                shopper_status?: "all" | "active";
                /** @description Comma list of booking types: walk_in, pre_scheduled, on_demand. */
                types?: string;
                /** @description The shopper's account. */
                user_id?: number;
                /** @description Comma list of booking statuses. */
                status?: string;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Paginated set of `AdminBookingResource` */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        data: components["schemas"]["AdminBookingResource"][];
                        links: {
                            first: string | null;
                            last: string | null;
                            prev: string | null;
                            next: string | null;
                        };
                        meta: {
                            current_page: number;
                            from: number | null;
                            last_page: number;
                            /** @description Generated paginator links. */
                            links: {
                                url: string | null;
                                label: string;
                                active: boolean;
                            }[];
                            /** @description Base path for paginator generated URLs. */
                            path: string | null;
                            /** @description Number of items shown per page. */
                            per_page: number;
                            /** @description Number of the last item in the slice. */
                            to: number | null;
                            /** @description Total number of items being paginated. */
                            total: number;
                        };
                    };
                };
            };
            401: components["responses"]["AuthenticationException"];
            422: components["responses"]["ValidationException"];
        };
    };
    "oversight.bookingsExport": {
        parameters: {
            query?: {
                per_page?: number;
                page?: number;
                store_id?: number;
                /** @description A record or booking number, or part of a store's name (ratings: also the comment). */
                search?: string;
                /** @description First Philippine calendar day, inclusive. */
                from?: string;
                /** @description Last Philippine calendar day, inclusive; at most 366 days after `from`. */
                to?: string;
                sort?: "newest" | "oldest";
                /** @description The level of `area`: region, province (NCR: district), city (or town) or barangay. Sent with `area`. */
                level?: "region" | "province" | "city" | "barangay" | null;
                /** @description A PSGC code at `level`; leave both out for the whole network. */
                area?: string | null;
                /** @description Comma list of listed, not_listed, low_credit, near_full; a store matching any of them counts. */
                store_status?: string;
                /** @description `active` counts only bookings by shoppers whose accounts are active. */
                shopper_status?: "all" | "active";
                /** @description Comma list of booking types: walk_in, pre_scheduled, on_demand. */
                types?: string;
                /** @description The shopper's account. */
                user_id?: number;
                /** @description Comma list of booking statuses. */
                status?: string;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Excel sheet of the filtered bookings. */
            200: {
                headers: {
                    /** @example attachment */
                    "Content-Disposition": string;
                    [name: string]: unknown;
                };
                content: {
                    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": string;
                };
            };
            401: components["responses"]["AuthenticationException"];
            422: components["responses"]["ValidationException"];
        };
    };
    "oversight.transactions": {
        parameters: {
            query?: {
                per_page?: number;
                page?: number;
                store_id?: number;
                /** @description A record or booking number, or part of a store's name (ratings: also the comment). */
                search?: string;
                /** @description First Philippine calendar day, inclusive. */
                from?: string;
                /** @description Last Philippine calendar day, inclusive; at most 366 days after `from`. */
                to?: string;
                sort?: "newest" | "oldest" | "amount" | "-amount";
                /** @description The level of `area`: region, province (NCR: district), city (or town) or barangay. Sent with `area`. */
                level?: "region" | "province" | "city" | "barangay" | null;
                /** @description A PSGC code at `level`; leave both out for the whole network. */
                area?: string | null;
                /** @description Comma list of listed, not_listed, low_credit, near_full; a store matching any of them counts. */
                store_status?: string;
                /** @description `active` counts only bookings by shoppers whose accounts are active. */
                shopper_status?: "all" | "active";
                /** @description Comma list of booking types: walk_in, pre_scheduled, on_demand. */
                types?: string;
                /** @description Comma list of payment statuses. */
                status?: string;
                /** @description Comma list of payment purposes. */
                purpose?: string;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Paginated set of `AdminTransactionResource` */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        data: components["schemas"]["AdminTransactionResource"][];
                        links: {
                            first: string | null;
                            last: string | null;
                            prev: string | null;
                            next: string | null;
                        };
                        meta: {
                            current_page: number;
                            from: number | null;
                            last_page: number;
                            /** @description Generated paginator links. */
                            links: {
                                url: string | null;
                                label: string;
                                active: boolean;
                            }[];
                            /** @description Base path for paginator generated URLs. */
                            path: string | null;
                            /** @description Number of items shown per page. */
                            per_page: number;
                            /** @description Number of the last item in the slice. */
                            to: number | null;
                            /** @description Total number of items being paginated. */
                            total: number;
                        };
                    };
                };
            };
            401: components["responses"]["AuthenticationException"];
            422: components["responses"]["ValidationException"];
        };
    };
    "oversight.transactionsExport": {
        parameters: {
            query?: {
                per_page?: number;
                page?: number;
                store_id?: number;
                /** @description A record or booking number, or part of a store's name (ratings: also the comment). */
                search?: string;
                /** @description First Philippine calendar day, inclusive. */
                from?: string;
                /** @description Last Philippine calendar day, inclusive; at most 366 days after `from`. */
                to?: string;
                sort?: "newest" | "oldest" | "amount" | "-amount";
                /** @description The level of `area`: region, province (NCR: district), city (or town) or barangay. Sent with `area`. */
                level?: "region" | "province" | "city" | "barangay" | null;
                /** @description A PSGC code at `level`; leave both out for the whole network. */
                area?: string | null;
                /** @description Comma list of listed, not_listed, low_credit, near_full; a store matching any of them counts. */
                store_status?: string;
                /** @description `active` counts only bookings by shoppers whose accounts are active. */
                shopper_status?: "all" | "active";
                /** @description Comma list of booking types: walk_in, pre_scheduled, on_demand. */
                types?: string;
                /** @description Comma list of payment statuses. */
                status?: string;
                /** @description Comma list of payment purposes. */
                purpose?: string;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Excel sheet of the filtered transactions. */
            200: {
                headers: {
                    /** @example attachment */
                    "Content-Disposition": string;
                    [name: string]: unknown;
                };
                content: {
                    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": string;
                };
            };
            401: components["responses"]["AuthenticationException"];
            422: components["responses"]["ValidationException"];
        };
    };
    "oversight.ratings": {
        parameters: {
            query?: {
                per_page?: number;
                page?: number;
                store_id?: number;
                /** @description A record or booking number, or part of a store's name (ratings: also the comment). */
                search?: string;
                /** @description First Philippine calendar day, inclusive. */
                from?: string;
                /** @description Last Philippine calendar day, inclusive; at most 366 days after `from`. */
                to?: string;
                sort?: "newest" | "oldest" | "score" | "-score";
                /** @description The level of `area`: region, province (NCR: district), city (or town) or barangay. Sent with `area`. */
                level?: "region" | "province" | "city" | "barangay" | null;
                /** @description A PSGC code at `level`; leave both out for the whole network. */
                area?: string | null;
                /** @description Comma list of listed, not_listed, low_credit, near_full; a store matching any of them counts. */
                store_status?: string;
                /** @description `active` counts only bookings by shoppers whose accounts are active. */
                shopper_status?: "all" | "active";
                /** @description Comma list of booking types: walk_in, pre_scheduled, on_demand. */
                types?: string;
                /** @description The shopper's account that left the rating. */
                user_id?: number;
                /** @description Comma list of star scores, 1 to 5. */
                score?: string;
                /** @description `shown` to shoppers, or `hidden` from them. */
                visibility?: "shown" | "hidden";
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Paginated set of `AdminRatingResource` */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        data: components["schemas"]["AdminRatingResource"][];
                        links: {
                            first: string | null;
                            last: string | null;
                            prev: string | null;
                            next: string | null;
                        };
                        meta: {
                            current_page: number;
                            from: number | null;
                            last_page: number;
                            /** @description Generated paginator links. */
                            links: {
                                url: string | null;
                                label: string;
                                active: boolean;
                            }[];
                            /** @description Base path for paginator generated URLs. */
                            path: string | null;
                            /** @description Number of items shown per page. */
                            per_page: number;
                            /** @description Number of the last item in the slice. */
                            to: number | null;
                            /** @description Total number of items being paginated. */
                            total: number;
                        };
                    };
                };
            };
            401: components["responses"]["AuthenticationException"];
            422: components["responses"]["ValidationException"];
        };
    };
    "oversight.ratingsExport": {
        parameters: {
            query?: {
                per_page?: number;
                page?: number;
                store_id?: number;
                /** @description A record or booking number, or part of a store's name (ratings: also the comment). */
                search?: string;
                /** @description First Philippine calendar day, inclusive. */
                from?: string;
                /** @description Last Philippine calendar day, inclusive; at most 366 days after `from`. */
                to?: string;
                sort?: "newest" | "oldest" | "score" | "-score";
                /** @description The level of `area`: region, province (NCR: district), city (or town) or barangay. Sent with `area`. */
                level?: "region" | "province" | "city" | "barangay" | null;
                /** @description A PSGC code at `level`; leave both out for the whole network. */
                area?: string | null;
                /** @description Comma list of listed, not_listed, low_credit, near_full; a store matching any of them counts. */
                store_status?: string;
                /** @description `active` counts only bookings by shoppers whose accounts are active. */
                shopper_status?: "all" | "active";
                /** @description Comma list of booking types: walk_in, pre_scheduled, on_demand. */
                types?: string;
                /** @description The shopper's account that left the rating. */
                user_id?: number;
                /** @description Comma list of star scores, 1 to 5. */
                score?: string;
                /** @description `shown` to shoppers, or `hidden` from them. */
                visibility?: "shown" | "hidden";
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Excel sheet of the filtered ratings. */
            200: {
                headers: {
                    /** @example attachment */
                    "Content-Disposition": string;
                    [name: string]: unknown;
                };
                content: {
                    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": string;
                };
            };
            401: components["responses"]["AuthenticationException"];
            422: components["responses"]["ValidationException"];
        };
    };
    "parcelIssue.index": {
        parameters: {
            query?: {
                store_id?: number;
                type?: components["schemas"]["ParcelIssueType"];
                per_page?: number;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Paginated set of `ParcelIssueResource` */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        data: components["schemas"]["ParcelIssueResource"][];
                        links: {
                            first: string | null;
                            last: string | null;
                            prev: string | null;
                            next: string | null;
                        };
                        meta: {
                            current_page: number;
                            from: number | null;
                            last_page: number;
                            /** @description Generated paginator links. */
                            links: {
                                url: string | null;
                                label: string;
                                active: boolean;
                            }[];
                            /** @description Base path for paginator generated URLs. */
                            path: string | null;
                            /** @description Number of items shown per page. */
                            per_page: number;
                            /** @description Number of the last item in the slice. */
                            to: number | null;
                            /** @description Total number of items being paginated. */
                            total: number;
                        };
                    };
                };
            };
            401: components["responses"]["AuthenticationException"];
            422: components["responses"]["ValidationException"];
        };
    };
    "parcelIssue.evidence": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                issue: number;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Authorized private parcel-issue evidence stream. */
            200: {
                headers: {
                    "Transfer-Encoding": "chunked";
                    [name: string]: unknown;
                };
                content: {
                    "text/html": string;
                    "application/octet-stream": string;
                };
            };
            401: components["responses"]["AuthenticationException"];
            404: components["responses"]["ModelNotFoundException"];
            /** @description Private-file service temporarily unavailable. */
            503: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": string;
                };
            };
        };
    };
    "paymentAdjustment.approve": {
        parameters: {
            query?: never;
            header: {
                /** @description Unique key for safely replaying this adjustment approval. */
                "Idempotency-Key": string;
            };
            path: {
                booking: number;
                adjustment: number;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description `PaymentAdjustmentResource` */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        data: components["schemas"]["PaymentAdjustmentResource"];
                    };
                };
            };
            401: components["responses"]["AuthenticationException"];
            403: components["responses"]["AuthorizationException"];
            422: components["responses"]["ValidationException"];
        };
    };
    "paymentAdjustment.evidence": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                booking: number;
                adjustment: number;
                evidence: number;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Authorized private adjustment-evidence stream. */
            200: {
                headers: {
                    "Transfer-Encoding": "chunked";
                    [name: string]: unknown;
                };
                content: {
                    "text/html": string;
                    "application/octet-stream": string;
                };
            };
            401: components["responses"]["AuthenticationException"];
            /** @description Private-file service temporarily unavailable. */
            503: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": string;
                };
            };
        };
    };
    "paymentDispute.shopperOpen": {
        parameters: {
            query?: never;
            header: {
                /** @description Unique key for safely replaying this dispute opening. */
                "Idempotency-Key": string;
            };
            path: {
                booking: number;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "multipart/form-data": components["schemas"]["OpenPaymentDisputeRequest"];
            };
        };
        responses: {
            /** @description `PaymentDisputeResource` */
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        data: components["schemas"]["PaymentDisputeResource"];
                    };
                };
            };
            401: components["responses"]["AuthenticationException"];
            403: components["responses"]["AuthorizationException"];
            422: components["responses"]["ValidationException"];
            /** @description Private-file upload rate limit exceeded. */
            429: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": string;
                };
            };
            /** @description Private-file service temporarily unavailable. */
            503: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": string;
                };
            };
        };
    };
    "paymentDispute.shopperAppend": {
        parameters: {
            query?: never;
            header: {
                /** @description Unique key for safely replaying this evidence append. */
                "Idempotency-Key": string;
            };
            path: {
                booking: number;
                dispute: number;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "multipart/form-data": components["schemas"]["AppendPaymentDisputeEvidenceRequest"];
            };
        };
        responses: {
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        data: {
                            id: number;
                            submitted_at: string;
                        };
                    };
                };
            };
            401: components["responses"]["AuthenticationException"];
            403: components["responses"]["AuthorizationException"];
            422: components["responses"]["ValidationException"];
            /** @description Private-file upload rate limit exceeded. */
            429: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": string;
                };
            };
            /** @description Private-file service temporarily unavailable. */
            503: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": string;
                };
            };
        };
    };
    "paymentDispute.shopperEvidence": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                booking: number;
                dispute: number;
                evidence: number;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Authorized private dispute-evidence stream. */
            200: {
                headers: {
                    "Transfer-Encoding": "chunked";
                    [name: string]: unknown;
                };
                content: {
                    "text/html": string;
                    "application/octet-stream": string;
                };
            };
            401: components["responses"]["AuthenticationException"];
            /** @description Private-file service temporarily unavailable. */
            503: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": string;
                };
            };
        };
    };
    "paymentDispute.ownerOpen": {
        parameters: {
            query?: never;
            header: {
                /** @description Unique key for safely replaying this dispute opening. */
                "Idempotency-Key": string;
            };
            path: {
                booking: number;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "multipart/form-data": components["schemas"]["OpenPaymentDisputeRequest"];
            };
        };
        responses: {
            /** @description `PaymentDisputeResource` */
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        data: components["schemas"]["PaymentDisputeResource"];
                    };
                };
            };
            401: components["responses"]["AuthenticationException"];
            403: components["responses"]["AuthorizationException"];
            422: components["responses"]["ValidationException"];
            /** @description Private-file upload rate limit exceeded. */
            429: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": string;
                };
            };
            /** @description Private-file service temporarily unavailable. */
            503: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": string;
                };
            };
        };
    };
    "paymentDispute.ownerAppend": {
        parameters: {
            query?: never;
            header: {
                /** @description Unique key for safely replaying this evidence append. */
                "Idempotency-Key": string;
            };
            path: {
                booking: number;
                dispute: number;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "multipart/form-data": components["schemas"]["AppendPaymentDisputeEvidenceRequest"];
            };
        };
        responses: {
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        data: {
                            id: number;
                            submitted_at: string;
                        };
                    };
                };
            };
            401: components["responses"]["AuthenticationException"];
            403: components["responses"]["AuthorizationException"];
            422: components["responses"]["ValidationException"];
            /** @description Private-file upload rate limit exceeded. */
            429: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": string;
                };
            };
            /** @description Private-file service temporarily unavailable. */
            503: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": string;
                };
            };
        };
    };
    "paymentDispute.ownerEvidence": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                booking: number;
                dispute: number;
                evidence: number;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Authorized private dispute-evidence stream. */
            200: {
                headers: {
                    "Transfer-Encoding": "chunked";
                    [name: string]: unknown;
                };
                content: {
                    "text/html": string;
                    "application/octet-stream": string;
                };
            };
            401: components["responses"]["AuthenticationException"];
            /** @description Private-file service temporarily unavailable. */
            503: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": string;
                };
            };
        };
    };
    "paymentDispute.resolve": {
        parameters: {
            query?: never;
            header: {
                /** @description Unique key for safely replaying this dispute resolution. */
                "Idempotency-Key": string;
            };
            path: {
                dispute: number;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["ResolvePaymentDisputeRequest"];
            };
        };
        responses: {
            /** @description `PaymentDisputeResource` */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        data: components["schemas"]["PaymentDisputeResource"];
                    };
                };
            };
            401: components["responses"]["AuthenticationException"];
            403: components["responses"]["AuthorizationException"];
            404: components["responses"]["ModelNotFoundException"];
            422: components["responses"]["ValidationException"];
        };
    };
    "paymentDispute.evidence": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                dispute: number;
                evidence: number;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Administrator-only private dispute-evidence stream. */
            200: {
                headers: {
                    "Transfer-Encoding": "chunked";
                    [name: string]: unknown;
                };
                content: {
                    "text/html": string;
                    "application/octet-stream": string;
                };
            };
            401: components["responses"]["AuthenticationException"];
            /** @description Private-file service temporarily unavailable. */
            503: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": string;
                };
            };
        };
    };
    "paymentDispute.adjustmentEvidence": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                adjustment: number;
                evidence: number;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Administrator-only private adjustment-evidence stream. */
            200: {
                headers: {
                    "Transfer-Encoding": "chunked";
                    [name: string]: unknown;
                };
                content: {
                    "text/html": string;
                    "application/octet-stream": string;
                };
            };
            401: components["responses"]["AuthenticationException"];
            /** @description Private-file service temporarily unavailable. */
            503: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": string;
                };
            };
        };
    };
    "paymentReference.index": {
        parameters: {
            query?: {
                status?: components["schemas"]["PaymentStatus"];
                per_page?: number;
            };
            header?: never;
            path: {
                booking: number;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Paginated set of `PaymentReferenceResource` */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        data: (components["schemas"]["PaymentReferenceResource"] & Record<string, never>)[];
                        links: {
                            first: string | null;
                            last: string | null;
                            prev: string | null;
                            next: string | null;
                        };
                        meta: {
                            current_page: number;
                            from: number | null;
                            last_page: number;
                            /** @description Generated paginator links. */
                            links: {
                                url: string | null;
                                label: string;
                                active: boolean;
                            }[];
                            /** @description Base path for paginator generated URLs. */
                            path: string | null;
                            /** @description Number of items shown per page. */
                            per_page: number;
                            /** @description Number of the last item in the slice. */
                            to: number | null;
                            /** @description Total number of items being paginated. */
                            total: number;
                        };
                    };
                };
            };
            401: components["responses"]["AuthenticationException"];
            403: components["responses"]["AuthorizationException"];
            422: components["responses"]["ValidationException"];
        };
    };
    "paymentReference.store": {
        parameters: {
            query?: never;
            header: {
                /** @description Unique key for safely replaying this payment submission. */
                "Idempotency-Key": string;
            };
            path: {
                booking: number;
            };
            cookie?: never;
        };
        requestBody?: {
            content: {
                "multipart/form-data": components["schemas"]["SubmitPaymentReferenceRequest"];
            };
        };
        responses: {
            /** @description `PaymentReferenceResource` */
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        data: components["schemas"]["PaymentReferenceResource"];
                    };
                };
            };
            401: components["responses"]["AuthenticationException"];
            403: components["responses"]["AuthorizationException"];
            422: components["responses"]["ValidationException"];
            /** @description Private-file upload rate limit exceeded. */
            429: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": string;
                };
            };
            /** @description Private-file service temporarily unavailable. */
            503: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": string;
                };
            };
        };
    };
    "pricingPolicy.show": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description `PricingPolicyResource` */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        data: components["schemas"]["PricingPolicyResource"];
                    };
                };
            };
            401: components["responses"]["AuthenticationException"];
            403: components["responses"]["AuthorizationException"];
        };
    };
    "pricingPolicyManagement.show": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description `AdminPricingPolicyResource` */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        data: components["schemas"]["AdminPricingPolicyResource"];
                    };
                };
            };
            401: components["responses"]["AuthenticationException"];
        };
    };
    "pricingPolicyManagement.store": {
        parameters: {
            query?: never;
            header: {
                /** @description Unique key for safely replaying a pricing policy save. */
                "Idempotency-Key": string;
            };
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["SavePricingPolicyRequest"];
            };
        };
        responses: {
            /** @description `AdminPricingPolicyResource` */
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        data: components["schemas"]["AdminPricingPolicyResource"];
                    };
                };
            };
            401: components["responses"]["AuthenticationException"];
            422: components["responses"]["ValidationException"];
        };
    };
    "pricingPolicyManagement.versions": {
        parameters: {
            query?: {
                per_page?: number;
                page?: number;
                status?: string;
                /** @description Audit lists: whose events (system means no actor). */
                role?: "administrator" | "store_owner" | "shopper" | "system";
                /** @description Audit lists: comma-separated action prefixes, any of which may match. */
                type?: string;
                /** @description Audit lists: refused means anything but success (failure, failed, refused). */
                outcome?: "success" | "refused";
                store_id?: number;
                user_id?: number;
                search?: string;
                from?: string;
                to?: string;
                sort?: "newest" | "oldest" | "name" | "-name" | "status" | "-status";
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Paginated set of `AdminPricingPolicyResource` */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        data: components["schemas"]["AdminPricingPolicyResource"][];
                        links: {
                            first: string | null;
                            last: string | null;
                            prev: string | null;
                            next: string | null;
                        };
                        meta: {
                            current_page: number;
                            from: number | null;
                            last_page: number;
                            /** @description Generated paginator links. */
                            links: {
                                url: string | null;
                                label: string;
                                active: boolean;
                            }[];
                            /** @description Base path for paginator generated URLs. */
                            path: string | null;
                            /** @description Number of items shown per page. */
                            per_page: number;
                            /** @description Number of the last item in the slice. */
                            to: number | null;
                            /** @description Total number of items being paginated. */
                            total: number;
                        };
                    };
                };
            };
            401: components["responses"]["AuthenticationException"];
            422: components["responses"]["ValidationException"];
        };
    };
    "pricingPolicyManagement.preview": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["PreviewPricingPolicyRequest"];
            };
        };
        responses: {
            /** @description `PricingPolicyPreviewResource` */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        data: components["schemas"]["PricingPolicyPreviewResource"];
                    };
                };
            };
            401: components["responses"]["AuthenticationException"];
            422: components["responses"]["ValidationException"];
        };
    };
    "privatePaymentProof.shopper": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                booking: number;
                paymentReference: number;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Authorized private payment-proof stream. */
            200: {
                headers: {
                    "Transfer-Encoding": "chunked";
                    [name: string]: unknown;
                };
                content: {
                    "text/html": string;
                    "application/octet-stream": string;
                };
            };
            401: components["responses"]["AuthenticationException"];
            403: components["responses"]["AuthorizationException"];
            /** @description Private-file service temporarily unavailable. */
            503: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": string;
                };
            };
        };
    };
    "privatePaymentProof.owner": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                paymentReference: number;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Authorized private payment-proof stream. */
            200: {
                headers: {
                    "Transfer-Encoding": "chunked";
                    [name: string]: unknown;
                };
                content: {
                    "text/html": string;
                    "application/octet-stream": string;
                };
            };
            401: components["responses"]["AuthenticationException"];
            403: components["responses"]["AuthorizationException"];
            /** @description Private-file service temporarily unavailable. */
            503: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": string;
                };
            };
        };
    };
    privatePaymentQr: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                booking: number;
                provider: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Authorized acceptance-snapshotted payment QR image. */
            200: {
                headers: {
                    "Transfer-Encoding": "chunked";
                    [name: string]: unknown;
                };
                content: {
                    "text/html": string;
                    "application/octet-stream": string;
                };
            };
            401: components["responses"]["AuthenticationException"];
            403: components["responses"]["AuthorizationException"];
            404: components["responses"]["ModelNotFoundException"];
            /** @description Private-file service temporarily unavailable. */
            503: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": string;
                };
            };
        };
    };
    privateStoreDocument: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                document: number;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Authorized private store-application document stream. */
            200: {
                headers: {
                    "Transfer-Encoding": "chunked";
                    [name: string]: unknown;
                };
                content: {
                    "text/html": string;
                    "application/octet-stream": string;
                };
            };
            401: components["responses"]["AuthenticationException"];
            /** @description An error */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        /**
                         * @description Error overview.
                         * @example
                         */
                        message: string;
                    };
                };
            };
            /** @description Store-application document not found. */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": string;
                };
            };
            /** @description Private-file service temporarily unavailable. */
            503: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": string;
                };
            };
        };
    };
    "storeApplication.destroyDocument": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                document: number;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description No content */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            401: components["responses"]["AuthenticationException"];
            403: components["responses"]["AuthorizationException"];
            404: components["responses"]["ModelNotFoundException"];
            422: components["responses"]["ValidationException"];
        };
    };
    "rating.store": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                booking: number;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["StoreRatingRequest"];
            };
        };
        responses: {
            /** @description `RatingResource` */
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        data: components["schemas"]["RatingResource"] & Record<string, never>;
                    };
                };
            };
            401: components["responses"]["AuthenticationException"];
            403: components["responses"]["AuthorizationException"];
            422: components["responses"]["ValidationException"];
        };
    };
    "rating.update": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                booking: number;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["StoreRatingRequest"];
            };
        };
        responses: {
            /** @description `RatingResource` */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        data: components["schemas"]["RatingResource"] & Record<string, never>;
                    };
                };
            };
            401: components["responses"]["AuthenticationException"];
            403: components["responses"]["AuthorizationException"];
            422: components["responses"]["ValidationException"];
        };
    };
    readiness: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description The service is ready. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        status: string;
                    };
                };
            };
            /** @description The service is not ready. */
            503: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        status: string;
                    };
                };
            };
        };
    };
    "receiptPhoto.shopper": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                booking: number;
                parcel: number;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Authorized private parcel receipt-photo stream. */
            200: {
                headers: {
                    "Transfer-Encoding": "chunked";
                    [name: string]: unknown;
                };
                content: {
                    "text/html": string;
                    "application/octet-stream": string;
                };
            };
            401: components["responses"]["AuthenticationException"];
            404: components["responses"]["ModelNotFoundException"];
            /** @description Private-file service temporarily unavailable. */
            503: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": string;
                };
            };
        };
    };
    "receiptPhoto.show": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                booking: number;
                parcel: number;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Authorized private parcel receipt-photo stream. */
            200: {
                headers: {
                    "Transfer-Encoding": "chunked";
                    [name: string]: unknown;
                };
                content: {
                    "text/html": string;
                    "application/octet-stream": string;
                };
            };
            401: components["responses"]["AuthenticationException"];
            404: components["responses"]["ModelNotFoundException"];
            /** @description Private-file service temporarily unavailable. */
            503: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": string;
                };
            };
        };
    };
    "receiptPhoto.replace": {
        parameters: {
            query?: never;
            header: {
                /** @description Unique key for safely replaying this mutation. */
                "Idempotency-Key": string;
            };
            path: {
                booking: number;
                parcel: number;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "multipart/form-data": components["schemas"]["ReplaceReceiptPhotoRequest"];
            };
        };
        responses: {
            /** @description `BookingResource` */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        data: components["schemas"]["BookingResource"] & Record<string, never>;
                    };
                };
            };
            401: components["responses"]["AuthenticationException"];
            403: components["responses"]["AuthorizationException"];
            /** @description Only the receipt photo of a received parcel can be replaced. */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        message: string;
                        errors: {
                            domain: string[];
                        };
                    };
                };
            };
            422: components["responses"]["ValidationException"];
            /** @description Private-file upload rate limit exceeded. */
            429: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": string;
                };
            };
            /** @description Private-file service temporarily unavailable. */
            503: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": string;
                };
            };
        };
    };
    "report.catalogue": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        data: {
                            sections: {
                                key: string;
                                title: string;
                                summary: string;
                                icon: string;
                                orientation: string;
                                formats: string[];
                                audiences: string[];
                                method: string | null;
                                pinnable: boolean;
                            }[];
                            templates: {
                                key: string;
                                name: string;
                                for: string;
                                icon: string;
                                tone: string;
                                audience: string;
                                sections: string[];
                                landscape_pages: number;
                            }[];
                        };
                    };
                };
            };
            401: components["responses"]["AuthenticationException"];
        };
    };
    "report.index": {
        parameters: {
            query?: {
                /** @description `draft`: your drafts, newest first. `made`: every administrator's built, building and failed reports. */
                status?: "draft" | "made";
                page?: number;
                per_page?: number;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Paginated set of `AdminReportResource` */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        data: (components["schemas"]["AdminReportResource"] & Record<string, never>)[];
                        links: {
                            first: string | null;
                            last: string | null;
                            prev: string | null;
                            next: string | null;
                        };
                        meta: {
                            current_page: number;
                            from: number | null;
                            last_page: number;
                            /** @description Generated paginator links. */
                            links: {
                                url: string | null;
                                label: string;
                                active: boolean;
                            }[];
                            /** @description Base path for paginator generated URLs. */
                            path: string | null;
                            /** @description Number of items shown per page. */
                            per_page: number;
                            /** @description Number of the last item in the slice. */
                            to: number | null;
                            /** @description Total number of items being paginated. */
                            total: number;
                        };
                    };
                };
            };
            401: components["responses"]["AuthenticationException"];
            422: components["responses"]["ValidationException"];
        };
    };
    "report.store": {
        parameters: {
            query?: never;
            header: {
                /** @description Unique key for safely replaying report creation. */
                "Idempotency-Key": string;
            };
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["CreateReportRequest"];
            };
        };
        responses: {
            /** @description `AdminReportResource` */
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        data: components["schemas"]["AdminReportResource"] & Record<string, never>;
                    };
                };
            };
            401: components["responses"]["AuthenticationException"];
            422: components["responses"]["ValidationException"];
        };
    };
    "report.show": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                /** @description The report ID */
                report: number;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description `AdminReportResource` */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        data: components["schemas"]["AdminReportResource"] & Record<string, never>;
                    };
                };
            };
            401: components["responses"]["AuthenticationException"];
            403: components["responses"]["AuthorizationException"];
            404: components["responses"]["ModelNotFoundException"];
        };
    };
    "report.destroy": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                /** @description The report ID */
                report: number;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description No content */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            401: components["responses"]["AuthenticationException"];
            403: components["responses"]["AuthorizationException"];
            404: components["responses"]["ModelNotFoundException"];
        };
    };
    "report.update": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                /** @description The report ID */
                report: number;
            };
            cookie?: never;
        };
        requestBody?: {
            content: {
                "application/json": components["schemas"]["UpdateReportRequest"];
            };
        };
        responses: {
            /** @description `AdminReportResource` */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        data: components["schemas"]["AdminReportResource"] & Record<string, never>;
                    };
                };
            };
            401: components["responses"]["AuthenticationException"];
            403: components["responses"]["AuthorizationException"];
            404: components["responses"]["ModelNotFoundException"];
            422: components["responses"]["ValidationException"];
        };
    };
    "report.preview": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                /** @description The report ID */
                report: number;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        data: {
                            html: string;
                            pages: {
                                n: number;
                                section: string;
                                title: string;
                                orientation: string;
                            }[];
                            period: {
                                from: string;
                                to: string;
                            };
                        };
                    };
                };
            };
            401: components["responses"]["AuthenticationException"];
            403: components["responses"]["AuthorizationException"];
            404: components["responses"]["ModelNotFoundException"];
        };
    };
    "report.generate": {
        parameters: {
            query?: never;
            header: {
                /** @description Unique key for safely replaying this request. */
                "Idempotency-Key": string;
            };
            path: {
                /** @description The report ID */
                report: number;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["AdminMutationRequest"];
            };
        };
        responses: {
            /** @description `AdminReportResource` */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        data: components["schemas"]["AdminReportResource"] & Record<string, never>;
                    };
                };
            };
            401: components["responses"]["AuthenticationException"];
            403: components["responses"]["AuthorizationException"];
            404: components["responses"]["ModelNotFoundException"];
            422: components["responses"]["ValidationException"];
        };
    };
    "report.pdf": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                /** @description The report ID */
                report: number;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            200: {
                headers: {
                    "Transfer-Encoding": "chunked";
                    [name: string]: unknown;
                };
                content: {
                    "text/html": string;
                };
            };
            401: components["responses"]["AuthenticationException"];
            403: components["responses"]["AuthorizationException"];
            404: components["responses"]["ModelNotFoundException"];
        };
    };
    "reportPin.index": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Array of `AdminReportPinResource` */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        data: components["schemas"]["AdminReportPinResource"][];
                    };
                };
            };
            401: components["responses"]["AuthenticationException"];
        };
    };
    "reportPin.store": {
        parameters: {
            query?: never;
            header: {
                /** @description Unique key for safely replaying this pin. */
                "Idempotency-Key": string;
            };
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["SaveReportPinRequest"];
            };
        };
        responses: {
            /** @description `AdminReportPinResource` */
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        data: components["schemas"]["AdminReportPinResource"];
                    };
                };
            };
            401: components["responses"]["AuthenticationException"];
            422: components["responses"]["ValidationException"];
        };
    };
    "reportPin.destroy": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                /** @description The pin ID */
                pin: number;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description No content */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            401: components["responses"]["AuthenticationException"];
            403: components["responses"]["AuthorizationException"];
            404: components["responses"]["ModelNotFoundException"];
        };
    };
    "reportSchedule.index": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Array of `AdminReportScheduleResource` */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        data: components["schemas"]["AdminReportScheduleResource"][];
                    };
                };
            };
            401: components["responses"]["AuthenticationException"];
        };
    };
    "reportSchedule.store": {
        parameters: {
            query?: never;
            header: {
                /** @description Unique key for safely replaying schedule creation. */
                "Idempotency-Key": string;
            };
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["SaveReportScheduleRequest"];
            };
        };
        responses: {
            /** @description `AdminReportScheduleResource` */
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        data: components["schemas"]["AdminReportScheduleResource"];
                    };
                };
            };
            401: components["responses"]["AuthenticationException"];
            422: components["responses"]["ValidationException"];
        };
    };
    "reportSchedule.recipients": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        data: {
                            id: number;
                            name: string;
                        }[];
                    };
                };
            };
            401: components["responses"]["AuthenticationException"];
        };
    };
    "reportSchedule.destroy": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                /** @description The schedule ID */
                schedule: number;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description No content */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            401: components["responses"]["AuthenticationException"];
            404: components["responses"]["ModelNotFoundException"];
        };
    };
    "reportSchedule.update": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                /** @description The schedule ID */
                schedule: number;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["SaveReportScheduleRequest"];
            };
        };
        responses: {
            /** @description `AdminReportScheduleResource` */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        data: components["schemas"]["AdminReportScheduleResource"];
                    };
                };
            };
            401: components["responses"]["AuthenticationException"];
            404: components["responses"]["ModelNotFoundException"];
            422: components["responses"]["ValidationException"];
        };
    };
    shopperOperation: {
        parameters: {
            query: {
                scope: "booking.create" | "payment.booking.submit" | "booking.cancel";
                key: string;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description `ShopperOperationResource` */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        data: components["schemas"]["ShopperOperationResource"];
                    };
                };
            };
            401: components["responses"]["AuthenticationException"];
            403: components["responses"]["AuthorizationException"];
            422: components["responses"]["ValidationException"];
        };
    };
    "shopperOperation.close": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["ShopperOperationRequest"];
            };
        };
        responses: {
            /** @description `ShopperOperationResource` */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        data: components["schemas"]["ShopperOperationResource"];
                    };
                };
            };
            401: components["responses"]["AuthenticationException"];
            403: components["responses"]["AuthorizationException"];
            422: components["responses"]["ValidationException"];
        };
    };
    "storeApplication.show": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description `StoreApplicationResource` */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        data: components["schemas"]["StoreApplicationResource"] & Record<string, never>;
                    };
                };
            };
            401: components["responses"]["AuthenticationException"];
            403: components["responses"]["AuthorizationException"];
            422: components["responses"]["ValidationException"];
        };
    };
    "storeApplication.store": {
        parameters: {
            query?: never;
            header: {
                /** @description Unique key for safely replaying application creation. */
                "Idempotency-Key": string;
            };
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["CreateStoreApplicationRequest"];
            };
        };
        responses: {
            /** @description `StoreApplicationResource` */
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        data: components["schemas"]["StoreApplicationResource"];
                    };
                };
            };
            401: components["responses"]["AuthenticationException"];
            403: components["responses"]["AuthorizationException"];
            422: components["responses"]["ValidationException"];
        };
    };
    "storeApplication.update": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: {
            content: {
                "application/json": components["schemas"]["UpdateStoreApplicationRequest"];
            };
        };
        responses: {
            /** @description `StoreApplicationResource` */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        data: components["schemas"]["StoreApplicationResource"] & Record<string, never>;
                    };
                };
            };
            401: components["responses"]["AuthenticationException"];
            403: components["responses"]["AuthorizationException"];
            422: components["responses"]["ValidationException"];
        };
    };
    "storeApplication.upload": {
        parameters: {
            query?: never;
            header: {
                /** @description Unique key for safely replaying this upload. */
                "Idempotency-Key": string;
            };
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "multipart/form-data": components["schemas"]["StoreDocumentRequest"];
            };
        };
        responses: {
            /** @description `StoreApplicationResource` */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        data: components["schemas"]["StoreApplicationResource"] & Record<string, never>;
                    };
                };
            };
            401: components["responses"]["AuthenticationException"];
            403: components["responses"]["AuthorizationException"];
            422: components["responses"]["ValidationException"];
            /** @description Private-file upload rate limit exceeded. */
            429: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": string;
                };
            };
            /** @description Private-file service temporarily unavailable. */
            503: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": string;
                };
            };
        };
    };
    "store-application.submit": {
        parameters: {
            query?: never;
            header: {
                /** @description Unique key for safely replaying this state change. */
                "Idempotency-Key": string;
            };
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description `StoreApplicationResource` */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        data: components["schemas"]["StoreApplicationResource"];
                    };
                };
            };
            401: components["responses"]["AuthenticationException"];
            403: components["responses"]["AuthorizationException"];
            422: components["responses"]["ValidationException"];
        };
    };
    "store-application.withdraw": {
        parameters: {
            query?: never;
            header: {
                /** @description Unique key for safely replaying this state change. */
                "Idempotency-Key": string;
            };
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description `StoreApplicationResource` */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        data: components["schemas"]["StoreApplicationResource"];
                    };
                };
            };
            401: components["responses"]["AuthenticationException"];
            403: components["responses"]["AuthorizationException"];
            422: components["responses"]["ValidationException"];
        };
    };
    "storeApplicationReview.index": {
        parameters: {
            query?: {
                per_page?: number;
                page?: number;
                /** @description One status, or several joined by commas (`approved,rejected`). */
                status?: string;
                /** @description Exact city, as listed by `/admin/store-applications/cities`. */
                city?: string;
                search?: string;
                /** @description `oldest` and `newest` go by submission time; `reviewed` puts the latest decisions first. */
                sort?: "oldest" | "newest" | "reviewed";
                /** @description `first`: never sent back for changes. `sent_back`: sent back for changes at least once. */
                round?: "first" | "sent_back";
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Paginated set of `AdminStoreApplicationResource` */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        data: (components["schemas"]["AdminStoreApplicationResource"] & Record<string, never>)[];
                        links: {
                            first: string | null;
                            last: string | null;
                            prev: string | null;
                            next: string | null;
                        };
                        meta: {
                            current_page: number;
                            from: number | null;
                            last_page: number;
                            /** @description Generated paginator links. */
                            links: {
                                url: string | null;
                                label: string;
                                active: boolean;
                            }[];
                            /** @description Base path for paginator generated URLs. */
                            path: string | null;
                            /** @description Number of items shown per page. */
                            per_page: number;
                            /** @description Number of the last item in the slice. */
                            to: number | null;
                            /** @description Total number of items being paginated. */
                            total: number;
                        };
                    };
                };
            };
            401: components["responses"]["AuthenticationException"];
            422: components["responses"]["ValidationException"];
        };
    };
    "storeApplicationReview.cities": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        data: string[];
                    };
                };
            };
            401: components["responses"]["AuthenticationException"];
        };
    };
    "storeApplicationReview.export": {
        parameters: {
            query?: {
                per_page?: number;
                page?: number;
                /** @description One status, or several joined by commas (`approved,rejected`). */
                status?: string;
                /** @description Exact city, as listed by `/admin/store-applications/cities`. */
                city?: string;
                search?: string;
                /** @description `oldest` and `newest` go by submission time; `reviewed` puts the latest decisions first. */
                sort?: "oldest" | "newest" | "reviewed";
                /** @description `first`: never sent back for changes. `sent_back`: sent back for changes at least once. */
                round?: "first" | "sent_back";
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Excel sheet of the filtered store applications. */
            200: {
                headers: {
                    /** @example attachment */
                    "Content-Disposition": string;
                    [name: string]: unknown;
                };
                content: {
                    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": string;
                };
            };
            401: components["responses"]["AuthenticationException"];
            422: components["responses"]["ValidationException"];
        };
    };
    "storeApplicationReview.show": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                /** @description The application ID */
                application: number;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description `AdminStoreApplicationResource` */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        data: components["schemas"]["AdminStoreApplicationResource"] & Record<string, never>;
                    };
                };
            };
            401: components["responses"]["AuthenticationException"];
            404: components["responses"]["ModelNotFoundException"];
        };
    };
    "storeApplicationReview.document": {
        parameters: {
            query?: {
                /** @description `thumb` answers a small JPEG preview instead of the original image. */
                size?: "thumb";
            };
            header?: never;
            path: {
                /** @description The application ID */
                application: number;
                /** @description The document ID */
                document: number;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Authorized private store-application document stream. */
            200: {
                headers: {
                    "Transfer-Encoding": "chunked";
                    [name: string]: unknown;
                };
                content: {
                    "image/jpeg": string;
                    "text/html": string;
                    "application/octet-stream": string;
                };
            };
            401: components["responses"]["AuthenticationException"];
            404: components["responses"]["ModelNotFoundException"];
            422: components["responses"]["ValidationException"];
            /** @description Private-file service temporarily unavailable. */
            503: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": string;
                };
            };
        };
    };
    "storeApplicationReview.approve": {
        parameters: {
            query?: never;
            header: {
                /** @description Unique key for safely replaying this decision. */
                "Idempotency-Key": string;
            };
            path: {
                /** @description The application ID */
                application: number;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["ApproveStoreApplicationRequest"];
            };
        };
        responses: {
            /** @description `AdminStoreApplicationResource` */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        data: components["schemas"]["AdminStoreApplicationResource"] & Record<string, never>;
                    };
                };
            };
            401: components["responses"]["AuthenticationException"];
            404: components["responses"]["ModelNotFoundException"];
            422: components["responses"]["ValidationException"];
        };
    };
    "storeApplicationReview.reject": {
        parameters: {
            query?: never;
            header: {
                /** @description Unique key for safely replaying this decision. */
                "Idempotency-Key": string;
            };
            path: {
                /** @description The application ID */
                application: number;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["AdminReasonRequest"];
            };
        };
        responses: {
            /** @description `AdminStoreApplicationResource` */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        data: components["schemas"]["AdminStoreApplicationResource"] & Record<string, never>;
                    };
                };
            };
            401: components["responses"]["AuthenticationException"];
            404: components["responses"]["ModelNotFoundException"];
            422: components["responses"]["ValidationException"];
        };
    };
    "storeApplicationReview.requestChanges": {
        parameters: {
            query?: never;
            header: {
                /** @description Unique key for safely replaying this decision. */
                "Idempotency-Key": string;
            };
            path: {
                /** @description The application ID */
                application: number;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["RequestStoreApplicationChangesRequest"];
            };
        };
        responses: {
            /** @description `AdminStoreApplicationResource` */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        data: components["schemas"]["AdminStoreApplicationResource"] & Record<string, never>;
                    };
                };
            };
            401: components["responses"]["AuthenticationException"];
            404: components["responses"]["ModelNotFoundException"];
            422: components["responses"]["ValidationException"];
        };
    };
    "storeDiscovery.index": {
        parameters: {
            query?: {
                search?: string;
                lat?: number | null;
                lng?: number | null;
                radius_km?: number;
                bookable?: boolean;
                payment_method?: components["schemas"]["PaymentMethod"];
                booking_type?: components["schemas"]["BookingType"];
                deferred_cod?: boolean;
                cod_amount?: number;
                /** @description How many parcels the shopper means to book, so credits and capacity are checked for all of them. */
                parcel_count?: number;
                per_page?: number;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Paginated set of `PublicStoreResource` */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        data: (components["schemas"]["PublicStoreResource"] & Record<string, never>)[];
                        links: {
                            first: string | null;
                            last: string | null;
                            prev: string | null;
                            next: string | null;
                        };
                        meta: {
                            current_page: number;
                            from: number | null;
                            last_page: number;
                            /** @description Generated paginator links. */
                            links: {
                                url: string | null;
                                label: string;
                                active: boolean;
                            }[];
                            /** @description Base path for paginator generated URLs. */
                            path: string | null;
                            /** @description Number of items shown per page. */
                            per_page: number;
                            /** @description Number of the last item in the slice. */
                            to: number | null;
                            /** @description Total number of items being paginated. */
                            total: number;
                        };
                    };
                };
            };
            401: components["responses"]["AuthenticationException"];
            403: components["responses"]["AuthorizationException"];
            422: components["responses"]["ValidationException"];
        };
    };
    "storeDiscovery.show": {
        parameters: {
            query?: {
                search?: string;
                lat?: number | null;
                lng?: number | null;
                radius_km?: number;
                bookable?: boolean;
                payment_method?: components["schemas"]["PaymentMethod"];
                booking_type?: components["schemas"]["BookingType"];
                deferred_cod?: boolean;
                cod_amount?: number;
                /** @description How many parcels the shopper means to book, so credits and capacity are checked for all of them. */
                parcel_count?: number;
                per_page?: number;
            };
            header?: never;
            path: {
                store: number;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description `PublicStoreResource` */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        data: components["schemas"]["PublicStoreResource"] & Record<string, never>;
                    };
                };
            };
            401: components["responses"]["AuthenticationException"];
            403: components["responses"]["AuthorizationException"];
            422: components["responses"]["ValidationException"];
        };
    };
    "storeDiscovery.availability": {
        parameters: {
            query?: {
                search?: string;
                lat?: number | null;
                lng?: number | null;
                radius_km?: number;
                bookable?: boolean;
                payment_method?: components["schemas"]["PaymentMethod"];
                booking_type?: components["schemas"]["BookingType"];
                deferred_cod?: boolean;
                cod_amount?: number;
                /** @description How many parcels the shopper means to book, so credits and capacity are checked for all of them. */
                parcel_count?: number;
                per_page?: number;
            };
            header?: never;
            path: {
                store: number;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description `StoreAvailabilityResource` */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        data: components["schemas"]["StoreAvailabilityResource"];
                    };
                };
            };
            401: components["responses"]["AuthenticationException"];
            403: components["responses"]["AuthorizationException"];
            422: components["responses"]["ValidationException"];
        };
    };
    "storeDiscovery.ratings": {
        parameters: {
            query?: {
                search?: string;
                lat?: number | null;
                lng?: number | null;
                radius_km?: number;
                bookable?: boolean;
                payment_method?: components["schemas"]["PaymentMethod"];
                booking_type?: components["schemas"]["BookingType"];
                deferred_cod?: boolean;
                cod_amount?: number;
                /** @description How many parcels the shopper means to book, so credits and capacity are checked for all of them. */
                parcel_count?: number;
                per_page?: number;
            };
            header?: never;
            path: {
                store: number;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Paginated set of `PublicRatingResource` */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        data: components["schemas"]["PublicRatingResource"][];
                        links: {
                            first: string | null;
                            last: string | null;
                            prev: string | null;
                            next: string | null;
                        };
                        meta: {
                            current_page: number;
                            from: number | null;
                            last_page: number;
                            /** @description Generated paginator links. */
                            links: {
                                url: string | null;
                                label: string;
                                active: boolean;
                            }[];
                            /** @description Base path for paginator generated URLs. */
                            path: string | null;
                            /** @description Number of items shown per page. */
                            per_page: number;
                            /** @description Number of the last item in the slice. */
                            to: number | null;
                            /** @description Total number of items being paginated. */
                            total: number;
                        };
                    };
                };
            };
            401: components["responses"]["AuthenticationException"];
            403: components["responses"]["AuthorizationException"];
            422: components["responses"]["ValidationException"];
        };
    };
    "storeDiscovery.photo": {
        parameters: {
            query?: {
                search?: string;
                lat?: number | null;
                lng?: number | null;
                radius_km?: number;
                bookable?: boolean;
                payment_method?: components["schemas"]["PaymentMethod"];
                booking_type?: components["schemas"]["BookingType"];
                deferred_cod?: boolean;
                cod_amount?: number;
                /** @description How many parcels the shopper means to book, so credits and capacity are checked for all of them. */
                parcel_count?: number;
                per_page?: number;
            };
            header?: never;
            path: {
                store: number;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Approved storefront photo stream. */
            200: {
                headers: {
                    "Transfer-Encoding": "chunked";
                    [name: string]: unknown;
                };
                content: {
                    "text/html": string;
                    "application/octet-stream": string;
                };
            };
            401: components["responses"]["AuthenticationException"];
            403: components["responses"]["AuthorizationException"];
            /** @description Store not listed, or it has no approved storefront photo. */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        /** @description Error overview. */
                        message: string;
                    };
                };
            };
            422: components["responses"]["ValidationException"];
            /** @description Private-file service temporarily unavailable. */
            503: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": string;
                };
            };
        };
    };
    "storeManagement.index": {
        parameters: {
            query?: {
                per_page?: number;
                page?: number;
                /** @description `listed` stores shoppers can find; `low_credit` and `near_full` are listed stores that need the owner's attention. */
                filter?: "all" | "listed" | "not_listed" | "low_credit" | "near_full";
                /** @description Exact city, as listed by `/admin/stores/cities`. */
                city?: string;
                /** @description Part of the store name or the owner's name. */
                search?: string;
                /** @description Defaults to `name`. `credits` puts the fewest credits first; `bookings` the most bookings first. */
                sort?: "name" | "-name" | "newest" | "oldest" | "credits" | "bookings";
                /** @description Store ids joined by commas, to export only the picked rows. */
                ids?: string;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Paginated set of `AdminStoreResource` */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        data: components["schemas"]["AdminStoreResource"][];
                        links: {
                            first: string | null;
                            last: string | null;
                            prev: string | null;
                            next: string | null;
                        };
                        meta: {
                            current_page: number;
                            from: number | null;
                            last_page: number;
                            /** @description Generated paginator links. */
                            links: {
                                url: string | null;
                                label: string;
                                active: boolean;
                            }[];
                            /** @description Base path for paginator generated URLs. */
                            path: string | null;
                            /** @description Number of items shown per page. */
                            per_page: number;
                            /** @description Number of the last item in the slice. */
                            to: number | null;
                            /** @description Total number of items being paginated. */
                            total: number;
                        };
                    };
                };
            };
            401: components["responses"]["AuthenticationException"];
            422: components["responses"]["ValidationException"];
        };
    };
    "storeManagement.counts": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        data: {
                            all: number;
                            listed: number;
                            not_listed: number;
                            low_credit: number;
                            near_full: number;
                        };
                    };
                };
            };
            401: components["responses"]["AuthenticationException"];
        };
    };
    "storeManagement.cities": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        data: string[];
                    };
                };
            };
            401: components["responses"]["AuthenticationException"];
        };
    };
    "storeManagement.export": {
        parameters: {
            query?: {
                per_page?: number;
                page?: number;
                /** @description `listed` stores shoppers can find; `low_credit` and `near_full` are listed stores that need the owner's attention. */
                filter?: "all" | "listed" | "not_listed" | "low_credit" | "near_full";
                /** @description Exact city, as listed by `/admin/stores/cities`. */
                city?: string;
                /** @description Part of the store name or the owner's name. */
                search?: string;
                /** @description Defaults to `name`. `credits` puts the fewest credits first; `bookings` the most bookings first. */
                sort?: "name" | "-name" | "newest" | "oldest" | "credits" | "bookings";
                /** @description Store ids joined by commas, to export only the picked rows. */
                ids?: string;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Excel sheet of the filtered stores. */
            200: {
                headers: {
                    /** @example attachment */
                    "Content-Disposition": string;
                    [name: string]: unknown;
                };
                content: {
                    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": string;
                };
            };
            401: components["responses"]["AuthenticationException"];
            422: components["responses"]["ValidationException"];
        };
    };
    "storeManagement.show": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                /** @description The store ID */
                store: number;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description `AdminStoreResource` */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        data: components["schemas"]["AdminStoreResource"] & Record<string, never>;
                    };
                };
            };
            401: components["responses"]["AuthenticationException"];
            404: components["responses"]["ModelNotFoundException"];
        };
    };
    "storeManagement.update": {
        parameters: {
            query?: never;
            header: {
                /** @description Unique key for safely replaying this change. */
                "Idempotency-Key": string;
            };
            path: {
                /** @description The store ID */
                store: number;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["EditStoreProfileRequest"];
            };
        };
        responses: {
            /** @description `AdminStoreResource` */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        data: components["schemas"]["AdminStoreResource"];
                    };
                };
            };
            401: components["responses"]["AuthenticationException"];
            404: components["responses"]["ModelNotFoundException"];
            422: components["responses"]["ValidationException"];
        };
    };
    "storeManagement.analytics": {
        parameters: {
            query: {
                from: string;
                to: string;
            };
            header?: never;
            path: {
                /** @description The store ID */
                store: number;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        data: {
                            range: {
                                from: string;
                                to: string;
                            };
                            bookings: {
                                total: number;
                                previous_total: number;
                                by_type: {
                                    [key: string]: number;
                                };
                                by_status: {
                                    [key: string]: number;
                                };
                                by_day: {
                                    [key: string]: number;
                                };
                            };
                            store_fees: {
                                total: string;
                                by_day: {
                                    [key: string]: string;
                                };
                            };
                            credits: {
                                [key: string]: number;
                            };
                        };
                    };
                };
            };
            401: components["responses"]["AuthenticationException"];
            404: components["responses"]["ModelNotFoundException"];
            422: components["responses"]["ValidationException"];
        };
    };
    "storeManagement.analyticsExport": {
        parameters: {
            query: {
                from: string;
                to: string;
                /** @description Sheets to include, joined by commas: bookings, fees, credits, ratings, and `owner` for the owner's name and contact (leave it out for anything shared outside head office). */
                sections: string;
            };
            header?: never;
            path: {
                /** @description The store ID */
                store: number;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Excel workbook of the store analytics. */
            200: {
                headers: {
                    /** @example attachment */
                    "Content-Disposition": string;
                    [name: string]: unknown;
                };
                content: {
                    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": string;
                };
            };
            401: components["responses"]["AuthenticationException"];
            404: components["responses"]["ModelNotFoundException"];
            422: components["responses"]["ValidationException"];
        };
    };
    "storeManagement.ledger": {
        parameters: {
            query?: {
                per_page?: number;
                page?: number;
            };
            header?: never;
            path: {
                /** @description The store ID */
                store: number;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Paginated set of `AdminCreditLedgerEntryResource` */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        data: components["schemas"]["AdminCreditLedgerEntryResource"][];
                        links: {
                            first: string | null;
                            last: string | null;
                            prev: string | null;
                            next: string | null;
                        };
                        meta: {
                            current_page: number;
                            from: number | null;
                            last_page: number;
                            /** @description Generated paginator links. */
                            links: {
                                url: string | null;
                                label: string;
                                active: boolean;
                            }[];
                            /** @description Base path for paginator generated URLs. */
                            path: string | null;
                            /** @description Number of items shown per page. */
                            per_page: number;
                            /** @description Number of the last item in the slice. */
                            to: number | null;
                            /** @description Total number of items being paginated. */
                            total: number;
                        };
                    };
                };
            };
            401: components["responses"]["AuthenticationException"];
            404: components["responses"]["ModelNotFoundException"];
            422: components["responses"]["ValidationException"];
        };
    };
    "storeManagement.adjustCredits": {
        parameters: {
            query?: never;
            header: {
                /** @description Unique key for safely replaying this change. */
                "Idempotency-Key": string;
            };
            path: {
                /** @description The store ID */
                store: number;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["AdjustStoreCreditsRequest"];
            };
        };
        responses: {
            /** @description `AdminStoreResource` */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        data: components["schemas"]["AdminStoreResource"];
                    };
                };
            };
            401: components["responses"]["AuthenticationException"];
            404: components["responses"]["ModelNotFoundException"];
            422: components["responses"]["ValidationException"];
        };
    };
    "storeManagement.deactivate": {
        parameters: {
            query?: never;
            header: {
                /** @description Unique key for safely replaying this state change. */
                "Idempotency-Key": string;
            };
            path: {
                /** @description The store ID */
                store: number;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["AdminReasonRequest"];
            };
        };
        responses: {
            /** @description `AdminStoreResource` */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        data: components["schemas"]["AdminStoreResource"];
                    };
                };
            };
            401: components["responses"]["AuthenticationException"];
            404: components["responses"]["ModelNotFoundException"];
            422: components["responses"]["ValidationException"];
        };
    };
    "storeManagement.reactivate": {
        parameters: {
            query?: never;
            header: {
                /** @description Unique key for safely replaying this state change. */
                "Idempotency-Key": string;
            };
            path: {
                /** @description The store ID */
                store: number;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["AdminReasonRequest"];
            };
        };
        responses: {
            /** @description `AdminStoreResource` */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        data: components["schemas"]["AdminStoreResource"];
                    };
                };
            };
            401: components["responses"]["AuthenticationException"];
            404: components["responses"]["ModelNotFoundException"];
            422: components["responses"]["ValidationException"];
        };
    };
    "storeOwnerBooking.index": {
        parameters: {
            query?: {
                status?: components["schemas"]["BookingStatus"] | null;
                booking_type?: components["schemas"]["BookingType"] | null;
                exclude_booking_type?: components["schemas"]["BookingType"] | null;
                from?: string | null;
                to?: string | null;
                per_page?: number | null;
                scope?: "current" | "history" | null;
                sort?: "newest" | "oldest" | "deadline" | null;
                page?: number | null;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Paginated set of `BookingResource` */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        data: components["schemas"]["BookingResource"][];
                        links: {
                            first: string | null;
                            last: string | null;
                            prev: string | null;
                            next: string | null;
                        };
                        meta: {
                            current_page: number;
                            from: number | null;
                            last_page: number;
                            /** @description Generated paginator links. */
                            links: {
                                url: string | null;
                                label: string;
                                active: boolean;
                            }[];
                            /** @description Base path for paginator generated URLs. */
                            path: string | null;
                            /** @description Number of items shown per page. */
                            per_page: number;
                            /** @description Number of the last item in the slice. */
                            to: number | null;
                            /** @description Total number of items being paginated. */
                            total: number;
                        };
                    };
                };
            };
            401: components["responses"]["AuthenticationException"];
            403: components["responses"]["AuthorizationException"];
            422: components["responses"]["ValidationException"];
        };
    };
    "storeOwnerBooking.show": {
        parameters: {
            query?: {
                status?: components["schemas"]["BookingStatus"] | null;
                booking_type?: components["schemas"]["BookingType"] | null;
                exclude_booking_type?: components["schemas"]["BookingType"] | null;
                from?: string | null;
                to?: string | null;
                per_page?: number | null;
                scope?: "current" | "history" | null;
                sort?: "newest" | "oldest" | "deadline" | null;
                page?: number | null;
            };
            header?: never;
            path: {
                booking: number;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description `BookingResource` */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        data: components["schemas"]["BookingResource"] & Record<string, never>;
                    };
                };
            };
            401: components["responses"]["AuthenticationException"];
            403: components["responses"]["AuthorizationException"];
            422: components["responses"]["ValidationException"];
        };
    };
    "storeOwnerBookingDecision.accept": {
        parameters: {
            query?: never;
            header: {
                /** @description Unique key for safely replaying this mutation. */
                "Idempotency-Key": string;
            };
            path: {
                booking: number;
            };
            cookie?: never;
        };
        requestBody?: {
            content: {
                "application/json": components["schemas"]["BookingDecisionRequest"];
            };
        };
        responses: {
            /** @description `BookingResource` */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        data: components["schemas"]["BookingResource"];
                    };
                };
            };
            401: components["responses"]["AuthenticationException"];
            403: components["responses"]["AuthorizationException"];
            /** @description The booking can no longer be accepted, or the store cannot hold it. */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        message: string;
                        errors: {
                            domain: string[];
                        };
                    };
                };
            };
            422: components["responses"]["ValidationException"];
        };
    };
    "storeOwnerBookingDecision.decline": {
        parameters: {
            query?: never;
            header: {
                /** @description Unique key for safely replaying this mutation. */
                "Idempotency-Key": string;
            };
            path: {
                booking: number;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["DeclineBookingRequest"];
            };
        };
        responses: {
            /** @description `BookingResource` */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        data: components["schemas"]["BookingResource"];
                    };
                };
            };
            401: components["responses"]["AuthenticationException"];
            403: components["responses"]["AuthorizationException"];
            /** @description The booking can no longer be declined. */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        message: string;
                        errors: {
                            domain: string[];
                        };
                    };
                };
            };
            422: components["responses"]["ValidationException"];
        };
    };
    storeOwnerBookingQrPreview: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["BookingQrPreviewRequest"];
            };
        };
        responses: {
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        data: {
                            valid: boolean;
                            booking_id: number;
                            booking_type: string;
                            parcel_count: number;
                            service_fee: string;
                            currency: string;
                        };
                    } | {
                        data: {
                            valid: boolean;
                        };
                    };
                };
            };
            401: components["responses"]["AuthenticationException"];
            403: components["responses"]["AuthorizationException"];
            422: components["responses"]["ValidationException"];
            /** @description More than 30 booking-QR scans in a minute for this owner, or 60 for this network. */
            429: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": string;
                };
            };
        };
    };
    "storeOwnerClaimVerification.store": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["VerifyClaimRequest"];
            };
        };
        responses: {
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        data: {
                            /** @constant */
                            result: "invalid";
                        };
                    };
                };
            };
            /** @description `ClaimVerificationResource` */
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        data: components["schemas"]["ClaimVerificationResource"] & Record<string, never>;
                    };
                };
            };
            401: components["responses"]["AuthenticationException"];
            403: components["responses"]["AuthorizationException"];
            422: components["responses"]["ValidationException"];
            /** @description More than 30 pickup-QR scans in a minute. */
            429: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": string;
                };
            };
        };
    };
    "storeOwnerClaimVerification.complete": {
        parameters: {
            query?: never;
            header: {
                /** @description Unique key for safely replaying this mutation. */
                "Idempotency-Key": string;
            };
            path: {
                verification: number;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description `ClaimVerificationResource` */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        data: components["schemas"]["ClaimVerificationResource"];
                    };
                };
            };
            401: components["responses"]["AuthenticationException"];
            403: components["responses"]["AuthorizationException"];
            /** @description The verification expired, was already used, or the parcel is not releasable. */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        message: string;
                        errors: {
                            domain: string[];
                        };
                    };
                };
            };
            422: components["responses"]["ValidationException"];
        };
    };
    storeOwnerDashboard: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        data: {
                            pending_requests: number;
                            payment_required_bookings: number;
                            active_bookings: number;
                            pending_parcels: number;
                            held_parcels: number;
                            credits: {
                                credit_balance: number;
                                reserved_credits: number;
                                available_credits: number;
                            };
                            next_response_deadline_at: string | null;
                            next_payment_deadline_at: string | null;
                            next_reservation_deadline_at: string | null;
                        };
                    };
                };
            };
            401: components["responses"]["AuthenticationException"];
        };
    };
    "storeOwnerHistory.transactions": {
        parameters: {
            query?: {
                status?: "completed" | "cancelled" | "declined" | "expired";
                from?: string;
                to?: string;
                sort?: "newest" | "oldest";
                per_page?: number;
                page?: number;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Paginated set of `TransactionResource` */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        data: (components["schemas"]["TransactionResource"] & Record<string, never>)[];
                        links: {
                            first: string | null;
                            last: string | null;
                            prev: string | null;
                            next: string | null;
                        };
                        meta: {
                            current_page: number;
                            from: number | null;
                            last_page: number;
                            /** @description Generated paginator links. */
                            links: {
                                url: string | null;
                                label: string;
                                active: boolean;
                            }[];
                            /** @description Base path for paginator generated URLs. */
                            path: string | null;
                            /** @description Number of items shown per page. */
                            per_page: number;
                            /** @description Number of the last item in the slice. */
                            to: number | null;
                            /** @description Total number of items being paginated. */
                            total: number;
                        };
                    };
                };
            };
            401: components["responses"]["AuthenticationException"];
            403: components["responses"]["AuthorizationException"];
            422: components["responses"]["ValidationException"];
        };
    };
    "storeOwnerHistory.earnings": {
        parameters: {
            query?: {
                status?: "completed" | "cancelled" | "declined" | "expired";
                from?: string;
                to?: string;
                sort?: "newest" | "oldest";
                per_page?: number;
                page?: number;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        data: {
                            total: string;
                            service_fee_total: string;
                            cod_conversion_fee_total: string;
                            currency: string;
                            completed_transactions: number;
                            completed_bookings: number;
                            completed_parcels: number;
                            from: string | null;
                            to: string | null;
                            days: {
                                date: string;
                                total: string;
                            }[];
                            by_method: {
                                method: string;
                                total: string;
                            }[];
                            deferred_cod_premium_total: string;
                            deferred_cod_premium_bookings: number;
                        };
                    };
                };
            };
            401: components["responses"]["AuthenticationException"];
            403: components["responses"]["AuthorizationException"];
            422: components["responses"]["ValidationException"];
        };
    };
    "storeOwnerHistory.ratings": {
        parameters: {
            query?: {
                status?: "completed" | "cancelled" | "declined" | "expired";
                from?: string;
                to?: string;
                sort?: "newest" | "oldest";
                per_page?: number;
                page?: number;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Paginated set of `RatingResource` */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        data: components["schemas"]["RatingResource"][];
                        links: {
                            first: string | null;
                            last: string | null;
                            prev: string | null;
                            next: string | null;
                        };
                        meta: {
                            current_page: number;
                            from: number | null;
                            last_page: number;
                            /** @description Generated paginator links. */
                            links: {
                                url: string | null;
                                label: string;
                                active: boolean;
                            }[];
                            /** @description Base path for paginator generated URLs. */
                            path: string | null;
                            /** @description Number of items shown per page. */
                            per_page: number;
                            /** @description Number of the last item in the slice. */
                            to: number | null;
                            /** @description Total number of items being paginated. */
                            total: number;
                            aggregate: {
                                average: number | null;
                                count: number;
                            };
                        };
                    };
                };
            };
            401: components["responses"]["AuthenticationException"];
            403: components["responses"]["AuthorizationException"];
            422: components["responses"]["ValidationException"];
        };
    };
    storeOwnerParcel: {
        parameters: {
            query?: {
                status?: components["schemas"]["ParcelStatus"];
                tracking_number?: string;
                per_page?: number;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Paginated set of `ParcelResource` */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        data: (components["schemas"]["ParcelResource"] & Record<string, never>)[];
                        links: {
                            first: string | null;
                            last: string | null;
                            prev: string | null;
                            next: string | null;
                        };
                        meta: {
                            current_page: number;
                            from: number | null;
                            last_page: number;
                            /** @description Generated paginator links. */
                            links: {
                                url: string | null;
                                label: string;
                                active: boolean;
                            }[];
                            /** @description Base path for paginator generated URLs. */
                            path: string | null;
                            /** @description Number of items shown per page. */
                            per_page: number;
                            /** @description Number of the last item in the slice. */
                            to: number | null;
                            /** @description Total number of items being paginated. */
                            total: number;
                        };
                    };
                };
            };
            401: components["responses"]["AuthenticationException"];
            403: components["responses"]["AuthorizationException"];
            422: components["responses"]["ValidationException"];
        };
    };
    storeOwnerParcelIssue: {
        parameters: {
            query?: never;
            header: {
                /** @description Unique key for safely replaying this mutation. */
                "Idempotency-Key": string;
            };
            path: {
                booking: number;
                parcel: number;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "multipart/form-data": components["schemas"]["ReportParcelIssueRequest"];
            };
        };
        responses: {
            /** @description `ParcelIssueResource` */
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        data: components["schemas"]["ParcelIssueResource"];
                    };
                };
            };
            401: components["responses"]["AuthenticationException"];
            403: components["responses"]["AuthorizationException"];
            /** @description The parcel is no longer arriving. */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        message: string;
                        errors: {
                            domain: string[];
                        };
                    };
                };
            };
            422: components["responses"]["ValidationException"];
            /** @description Private-file upload rate limit exceeded. */
            429: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": string;
                };
            };
            /** @description Private-file service temporarily unavailable. */
            503: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": string;
                };
            };
        };
    };
    storeOwnerParcelReceipt: {
        parameters: {
            query?: never;
            header: {
                /** @description Unique key for safely replaying this mutation. */
                "Idempotency-Key": string;
            };
            path: {
                booking: number;
                parcel: number;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "multipart/form-data": components["schemas"]["ReceiveParcelRequest"];
            };
        };
        responses: {
            /** @description `BookingResource` */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        data: components["schemas"]["BookingResource"] & Record<string, never>;
                    };
                };
            };
            401: components["responses"]["AuthenticationException"];
            403: components["responses"]["AuthorizationException"];
            /** @description The parcel cannot be received in its current state. */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        message: string;
                        errors: {
                            domain: string[];
                        };
                    };
                };
            };
            422: components["responses"]["ValidationException"];
            /** @description Private-file upload rate limit exceeded. */
            429: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": string;
                };
            };
            /** @description Private-file service temporarily unavailable. */
            503: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": string;
                };
            };
        };
    };
    storeOwnerPaymentAdjustment: {
        parameters: {
            query?: never;
            header: {
                /** @description Unique key for safely replaying this adjustment proposal. */
                "Idempotency-Key": string;
            };
            path: {
                booking: number;
                parcel: number;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "multipart/form-data": components["schemas"]["ProposeActualCodAdjustmentRequest"];
            };
        };
        responses: {
            /** @description `PaymentAdjustmentResource` */
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        data: components["schemas"]["PaymentAdjustmentResource"];
                    };
                };
            };
            401: components["responses"]["AuthenticationException"];
            403: components["responses"]["AuthorizationException"];
            422: components["responses"]["ValidationException"];
            /** @description Private-file upload rate limit exceeded. */
            429: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": string;
                };
            };
            /** @description Private-file service temporarily unavailable. */
            503: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": string;
                };
            };
        };
    };
    "storeOwnerPaymentAdjustment.evidence": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                booking: number;
                adjustment: number;
                evidence: number;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Authorized private adjustment-evidence stream. */
            200: {
                headers: {
                    "Transfer-Encoding": "chunked";
                    [name: string]: unknown;
                };
                content: {
                    "text/html": string;
                    "application/octet-stream": string;
                };
            };
            401: components["responses"]["AuthenticationException"];
            /** @description Private-file service temporarily unavailable. */
            503: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": string;
                };
            };
        };
    };
    "storeOwnerPaymentReference.index": {
        parameters: {
            query?: {
                status?: components["schemas"]["PaymentStatus"];
                per_page?: number;
                booking_id?: number;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Paginated set of `PaymentReferenceResource` */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        data: (components["schemas"]["PaymentReferenceResource"] & Record<string, never>)[];
                        links: {
                            first: string | null;
                            last: string | null;
                            prev: string | null;
                            next: string | null;
                        };
                        meta: {
                            current_page: number;
                            from: number | null;
                            last_page: number;
                            /** @description Generated paginator links. */
                            links: {
                                url: string | null;
                                label: string;
                                active: boolean;
                            }[];
                            /** @description Base path for paginator generated URLs. */
                            path: string | null;
                            /** @description Number of items shown per page. */
                            per_page: number;
                            /** @description Number of the last item in the slice. */
                            to: number | null;
                            /** @description Total number of items being paginated. */
                            total: number;
                        };
                    };
                };
            };
            401: components["responses"]["AuthenticationException"];
            403: components["responses"]["AuthorizationException"];
            422: components["responses"]["ValidationException"];
        };
    };
    "storeOwnerPaymentReference.show": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                paymentReference: number;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description `PaymentReferenceResource` */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        data: components["schemas"]["PaymentReferenceResource"] & Record<string, never>;
                    };
                };
            };
            401: components["responses"]["AuthenticationException"];
            403: components["responses"]["AuthorizationException"];
        };
    };
    "storeOwnerPaymentReference.confirm": {
        parameters: {
            query?: never;
            header: {
                /** @description Unique key for safely replaying this confirmation. */
                "Idempotency-Key": string;
            };
            path: {
                paymentReference: number;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description `PaymentReferenceResource` */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        data: components["schemas"]["PaymentReferenceResource"];
                    };
                };
            };
            401: components["responses"]["AuthenticationException"];
            403: components["responses"]["AuthorizationException"];
            422: components["responses"]["ValidationException"];
        };
    };
    "storeOwnerPaymentReference.reject": {
        parameters: {
            query?: never;
            header: {
                /** @description Unique key for safely replaying this rejection. */
                "Idempotency-Key": string;
            };
            path: {
                paymentReference: number;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["RejectPaymentReferenceRequest"];
            };
        };
        responses: {
            /** @description `PaymentReferenceResource` */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        data: components["schemas"]["PaymentReferenceResource"];
                    };
                };
            };
            401: components["responses"]["AuthenticationException"];
            403: components["responses"]["AuthorizationException"];
            422: components["responses"]["ValidationException"];
        };
    };
    storeOwnerRefund: {
        parameters: {
            query?: never;
            header: {
                /** @description Unique key for safely replaying this refund settlement. */
                "Idempotency-Key": string;
            };
            path: {
                booking: number;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "multipart/form-data": components["schemas"]["RecordRefundRequest"];
            };
        };
        responses: {
            /** @description `PaymentReferenceResource` */
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        data: components["schemas"]["PaymentReferenceResource"];
                    };
                };
            };
            401: components["responses"]["AuthenticationException"];
            403: components["responses"]["AuthorizationException"];
            422: components["responses"]["ValidationException"];
            /** @description Private-file upload rate limit exceeded. */
            429: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": string;
                };
            };
            /** @description Private-file service temporarily unavailable. */
            503: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": string;
                };
            };
        };
    };
    "storeOwnerStore.show": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description `StoreOwnerStoreResource` */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        data: components["schemas"]["StoreOwnerStoreResource"];
                    };
                };
            };
            401: components["responses"]["AuthenticationException"];
            403: components["responses"]["AuthorizationException"];
        };
    };
    "storeOwnerStore.update": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: {
            content: {
                "application/json": components["schemas"]["UpdateStoreProfileRequest"];
            };
        };
        responses: {
            /** @description `StoreOwnerStoreResource` */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        data: components["schemas"]["StoreOwnerStoreResource"];
                    };
                };
            };
            401: components["responses"]["AuthenticationException"];
            403: components["responses"]["AuthorizationException"];
            422: components["responses"]["ValidationException"];
        };
    };
    "storeOwnerStore.photo": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Storefront photo stream. */
            200: {
                headers: {
                    "Transfer-Encoding": "chunked";
                    [name: string]: unknown;
                };
                content: {
                    "text/html": string;
                    "application/octet-stream": string;
                };
            };
            401: components["responses"]["AuthenticationException"];
            403: components["responses"]["AuthorizationException"];
            /** @description The store has no storefront photo yet. */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        /** @description Error overview. */
                        message: string;
                    };
                };
            };
            /** @description Private-file service temporarily unavailable. */
            503: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": string;
                };
            };
        };
    };
    "storeOwnerStore.updatePhoto": {
        parameters: {
            query?: never;
            header: {
                /** @description Unique key for safely replaying this request. */
                "Idempotency-Key": string;
            };
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "multipart/form-data": components["schemas"]["UpdateStorePhotoRequest"];
            };
        };
        responses: {
            /** @description `StoreOwnerStoreResource` */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        data: components["schemas"]["StoreOwnerStoreResource"];
                    };
                };
            };
            401: components["responses"]["AuthenticationException"];
            403: components["responses"]["AuthorizationException"];
            422: components["responses"]["ValidationException"];
            /** @description Private-file upload rate limit exceeded. */
            429: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": string;
                };
            };
            /** @description Private-file service temporarily unavailable. */
            503: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": string;
                };
            };
        };
    };
    "storeOwnerStore.settings": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description `StoreSettingsResource` */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        data: components["schemas"]["StoreSettingsResource"];
                    };
                };
            };
            401: components["responses"]["AuthenticationException"];
            403: components["responses"]["AuthorizationException"];
        };
    };
    "storeOwnerStore.updateSettings": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["UpdateStoreSettingsRequest"];
            };
        };
        responses: {
            /** @description `StoreSettingsResource` */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        data: components["schemas"]["StoreSettingsResource"];
                    };
                };
            };
            401: components["responses"]["AuthenticationException"];
            403: components["responses"]["AuthorizationException"];
            422: components["responses"]["ValidationException"];
        };
    };
    "storeOwnerStore.open": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description `StoreSettingsResource` */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        data: components["schemas"]["StoreSettingsResource"];
                    };
                };
            };
            401: components["responses"]["AuthenticationException"];
            403: components["responses"]["AuthorizationException"];
        };
    };
    "storeOwnerStore.availability": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        data: {
                            store_id: number;
                            max_parcel_capacity: number;
                            held_parcels: number;
                            reserved_parcels: number;
                            is_bookable: boolean;
                            unavailable_reasons: string[];
                            credit_balance: number;
                            reserved_credits: number;
                            available_credits: number;
                        };
                    };
                };
            };
            401: components["responses"]["AuthenticationException"];
            403: components["responses"]["AuthorizationException"];
        };
    };
    "transaction.index": {
        parameters: {
            query?: {
                status?: "completed" | "cancelled" | "declined" | "expired";
                from?: string;
                to?: string;
                sort?: "newest" | "oldest";
                per_page?: number;
                page?: number;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Paginated set of `TransactionResource` */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        data: (components["schemas"]["TransactionResource"] & Record<string, never>)[];
                        links: {
                            first: string | null;
                            last: string | null;
                            prev: string | null;
                            next: string | null;
                        };
                        meta: {
                            current_page: number;
                            from: number | null;
                            last_page: number;
                            /** @description Generated paginator links. */
                            links: {
                                url: string | null;
                                label: string;
                                active: boolean;
                            }[];
                            /** @description Base path for paginator generated URLs. */
                            path: string | null;
                            /** @description Number of items shown per page. */
                            per_page: number;
                            /** @description Number of the last item in the slice. */
                            to: number | null;
                            /** @description Total number of items being paginated. */
                            total: number;
                        };
                    };
                };
            };
            401: components["responses"]["AuthenticationException"];
            403: components["responses"]["AuthorizationException"];
            422: components["responses"]["ValidationException"];
        };
    };
    "transaction.show": {
        parameters: {
            query?: {
                status?: "completed" | "cancelled" | "declined" | "expired";
                from?: string;
                to?: string;
                sort?: "newest" | "oldest";
                per_page?: number;
                page?: number;
            };
            header?: never;
            path: {
                booking: number;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description `TransactionResource` */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        data: components["schemas"]["TransactionResource"] & Record<string, never>;
                    };
                };
            };
            401: components["responses"]["AuthenticationException"];
            403: components["responses"]["AuthorizationException"];
            422: components["responses"]["ValidationException"];
        };
    };
}
