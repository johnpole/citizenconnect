package com.example.dmv.controller;

import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.core.user.OAuth2User;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.HashMap;
import java.util.Map;

/**
 * REST controller for handling user-related operations.
 * Exposes endpoints to retrieve information about the currently authenticated
 * user.
 */
@RestController
@RequestMapping("/api/user")
public class UserController {

    /**
     * Retrieves the profile information of the currently authenticated OAuth2 user.
     *
     * @param principal The OAuth2User object containing profile data supplied by
     *                  the Identity Provider (e.g. Google).
     * @return A map containing authentication status and user details if
     *         authenticated.
     */
    @GetMapping("/me")
    public Map<String, Object> getCurrentUser(@AuthenticationPrincipal OAuth2User principal) {
        Map<String, Object> response = new HashMap<>();

        // Check if the user is successfully authenticated via OAuth2
        if (principal != null) {
            response.put("authenticated", true);

            // Extract standard OIDC attributes from the OAuth2 profile
            response.put("name", principal.getAttribute("name"));
            response.put("email", principal.getAttribute("email"));
            response.put("picture", principal.getAttribute("picture"));
            response.put("givenName", principal.getAttribute("given_name"));
            response.put("familyName", principal.getAttribute("family_name"));

            // For demo purposes, forcefully assign APPLICANT role to any incoming Google
            // user.
            // In a production environment, this should be mapped dynamically from a
            // database or enterprise directory.
            response.put("role", "APPLICANT");
        } else {
            // User is not authenticated; return a minimal response
            response.put("authenticated", false);
        }

        return response;
    }
}
