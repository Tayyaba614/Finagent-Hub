const FinAgentCharts = {
  renderFinancialChart(metrics = {}) {
    const chartContainer = document.getElementById("cashflowChart");
    if (!chartContainer) {
      console.warn("Element #cashflowChart not found.");
      return;
    }
    if (typeof Plotly === "undefined") {
      console.warn("Plotly library is not loaded.");
      return;
    }

    const income = Number(metrics.total_income ?? 0);
    const expense = Number(metrics.total_expense ?? 0);
    const net = Number(metrics.net_cash_flow ?? (income - expense));
    const maxAbs = Math.max(Math.abs(income), Math.abs(expense), Math.abs(net));

    const trace = {
      x: ["Total Income", "Total Expense", "Net Cash Flow"],
      y: [income, expense, net],
      type: "bar",
      text: [
        `Rs. ${income.toLocaleString()}`,
        `Rs. ${expense.toLocaleString()}`,
        `Rs. ${net.toLocaleString()}`
      ],
      textposition: "auto",
      marker: {
        color: ["#16a34a", "#dc2626", net >= 0 ? "#2563eb" : "#d97706"]
      }
    };

    const layout = {
      margin: { t: 20, r: 20, l: 60, b: 40 },
      paper_bgcolor: "transparent",
      plot_bgcolor: "transparent",
      yaxis: {
        title: "Amount (Rs.)",
        gridcolor: "#e2e8f0",
        ...(maxAbs === 0 ? { range: [0, 100] } : {})
      },
      font: { family: "Inter, system-ui, sans-serif", color: "#1e293b" }
    };

    Plotly.react(chartContainer, [trace], layout, { responsive: true, displayModeBar: false });
  }
};

window.FinAgentCharts = FinAgentCharts;