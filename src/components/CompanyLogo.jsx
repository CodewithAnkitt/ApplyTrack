
import { useEffect, useState } from "react";
import { supabase } from "../lib/supabaseClient";

const companyDomains = {
  google: "google.com",
  infosys: "infosys.com",
  tcs: "tcs.com",
  microsoft: "microsoft.com",
  amazon: "amazon.com",
  flipkart: "flipkart.com",
  adobe: "adobe.com",
  zoho: "zoho.com",
};

function getDomain(companyName, domain) {
  if (domain) {
    return domain
      .replace(/^https?:\/\//, "")
      .replace(/^www\./, "")
      .split("/")[0];
  }

  return companyDomains[companyName?.trim().toLowerCase()] || "";
}

function CompanyLogo({
  companyName,
  companyId,
  domain,
  size = "normal",
}) {
  const [imageUrl, setImageUrl] = useState(null);

  const fallbackDomain = getDomain(companyName, domain);

  const fallbackUrl = fallbackDomain
    ? `https://www.google.com/s2/favicons?domain=${encodeURIComponent(
        fallbackDomain
      )}&sz=128`
    : null;

  useEffect(() => {
    let active = true;

    async function fetchCompanyLogo() {
      setImageUrl(null);

      if (!companyName && !companyId) return;

      let query = supabase
        .from("companies")
        .select("logo_url, verification_status, domain");

      if (companyId) {
        query = query.eq("id", companyId);
      } else {
        query = query.eq(
          "normalized_name",
          companyName.trim().toLowerCase()
        );
      }

      const { data, error } = await query.maybeSingle();

      if (!active) return;

      if (
        !error &&
        data?.verification_status === "verified" &&
        data?.logo_url
      ) {
        setImageUrl(data.logo_url);
      } else {
        const companyDomain = getDomain(
          companyName,
          data?.domain || domain
        );

        setImageUrl(
          companyDomain
            ? `https://www.google.com/s2/favicons?domain=${encodeURIComponent(
                companyDomain
              )}&sz=128`
            : null
        );
      }
    }

    fetchCompanyLogo();

    return () => {
      active = false;
    };
  }, [companyName, companyId, domain]);

  const initial =
    companyName?.trim().charAt(0).toUpperCase() || "?";

  function handleImageError() {
    if (imageUrl && fallbackUrl && imageUrl !== fallbackUrl) {
      setImageUrl(fallbackUrl);
    } else {
      setImageUrl(null);
    }
  }

  return (
    <div className={`auto-company-logo ${size}`}>
      {imageUrl ? (
        <img
          src={imageUrl}
          alt={`${companyName} logo`}
          onError={handleImageError}
        />
      ) : (
        <span>{initial}</span>
      )}
    </div>
  );
}

export default CompanyLogo;
