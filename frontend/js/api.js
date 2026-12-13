const FinAgentAPI = {
  async analyzeDocuments(files) {
    const formData = new FormData();
    for (const file of files) {
      formData.append("files", file);
    }

    const response = await fetch(`${CONFIG.API_BASE_URL}/api/analyze`, {
      method: "POST",
      body: formData
    });

    if (!response.ok) {
      const err = await response.json().catch(() => ({}));
      throw new Error(err.detail || "Document analysis failed.");
    }
    return response.json();
  },

  async updateReviewStatus(anomalyId, status) {
    const response = await fetch(`${CONFIG.API_BASE_URL}/api/review/${anomalyId}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status })
    });

    if (!response.ok) {
      const err = await response.json().catch(() => ({}));
      throw new Error(err.detail || "Failed to update review status.");
    }
    return response.json();
  },

  async askQuestion(question) {
    const response = await fetch(`${CONFIG.API_BASE_URL}/api/ask`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ question })
    });

    if (!response.ok) {
      const err = await response.json().catch(() => ({}));
      throw new Error(err.detail || "Failed to get response from FinAgent.");
    }
    return response.json();
  }
};